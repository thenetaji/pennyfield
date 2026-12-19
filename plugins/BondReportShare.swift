import UIKit
import UniformTypeIdentifiers

final class ShareViewController: UIViewController {
  private let status = UILabel()
  private let done = UIButton(type: .system)
  private var started = false

  override func viewDidLoad() {
    super.viewDidLoad()
    view.backgroundColor = .systemBackground
    status.text = "Saving reports…"
    status.font = .preferredFont(forTextStyle: .body)
    status.adjustsFontForContentSizeCategory = true
    status.textAlignment = .center
    status.numberOfLines = 0
    done.setTitle("Done", for: .normal)
    done.titleLabel?.font = .preferredFont(forTextStyle: .headline)
    done.addTarget(self, action: #selector(closeShareSheet), for: .touchUpInside)
    done.isHidden = true
    let stack = UIStackView(arrangedSubviews: [status, done])
    stack.axis = .vertical
    stack.spacing = 16
    stack.translatesAutoresizingMaskIntoConstraints = false
    view.addSubview(stack)
    NSLayoutConstraint.activate([
      stack.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor, constant: 24),
      stack.leadingAnchor.constraint(equalTo: view.layoutMarginsGuide.leadingAnchor),
      stack.trailingAnchor.constraint(equalTo: view.layoutMarginsGuide.trailingAnchor),
    ])
  }

  override func viewDidAppear(_ animated: Bool) {
    super.viewDidAppear(animated)
    guard !started else { return }
    started = true
    Task {
      do {
        let (saved, failed) = try await saveReports()
        if saved == 0 {
          status.text = "No reports saved. Share an Excel or CSV file."
        } else {
          let summary = saved == 1 ? "Report saved." : "\(saved) reports saved."
          let failures = failed == 0 ? "" : " \(failed) could not be saved."
          status.text = "\(summary)\(failures) Open Pennyfield to review."
        }
      } catch {
        status.text = "Couldn’t save the reports. Save them to Files and import them in Pennyfield."
      }
      done.isHidden = false
    }
  }

  @objc private func closeShareSheet() {
    extensionContext?.completeRequest(returningItems: [], completionHandler: nil)
  }

  private func saveReports() async throws -> (Int, Int) {
    guard let container = sharedContainer() else { throw CocoaError(.fileNoSuchFile) }
    let fm = FileManager.default
    let inbox = container.appendingPathComponent("BondReportInbox", isDirectory: true)
    let id = UUID().uuidString
    let staging = inbox.appendingPathComponent(".\(id)", isDirectory: true)
    try fm.createDirectory(at: staging, withIntermediateDirectories: true)
    defer { try? fm.removeItem(at: staging) }
    let providers = (extensionContext?.inputItems as? [NSExtensionItem] ?? [])
      .flatMap { $0.attachments ?? [] }
    var saved = 0
    for (index, provider) in providers.enumerated() {
      let destination = staging.appendingPathComponent(String(index), isDirectory: true)
      try fm.createDirectory(at: destination, withIntermediateDirectories: true)
      if await copyReport(provider, into: destination) { saved += 1 }
      else { try? fm.removeItem(at: destination) }
    }
    if saved > 0 {
      // Publish only after every provider finishes. The app can read any visible batch.
      try fm.moveItem(at: staging, to: inbox.appendingPathComponent(id, isDirectory: true))
    }
    return (saved, providers.count - saved)
  }

  private func copyReport(_ provider: NSItemProvider, into destination: URL) async -> Bool {
    let supported = ["xlsx", "csv"]
    let name = provider.suggestedName.map { ($0 as NSString).lastPathComponent }
    let suggestedExtension = name.map { ($0 as NSString).pathExtension.lowercased() }
    let types = provider.registeredTypeIdentifiers
    let reportTypes = types.filter { identifier in
      guard let ext = UTType(identifier)?.preferredFilenameExtension else { return false }
      return supported.contains(ext.lowercased())
    }
    let fallbackTypes = types.filter { !reportTypes.contains($0) }
    for type in reportTypes + fallbackTypes {
      let copied = await withCheckedContinuation { (continuation: CheckedContinuation<Bool, Never>) in
        provider.loadFileRepresentation(forTypeIdentifier: type) { source, _ in
          guard let source else {
            continuation.resume(returning: false)
            return
          }
          // The provider may delete this temporary file as soon as the callback returns.
          let sourceExtension = source.pathExtension.lowercased()
          let ext = [suggestedExtension, sourceExtension, UTType(type)?.preferredFilenameExtension]
            .compactMap { $0?.lowercased() }.first { supported.contains($0) }
          guard let ext else {
            continuation.resume(returning: false)
            return
          }
          let original = name ?? source.lastPathComponent
          let stem = (original as NSString).deletingPathExtension
          let file = destination.appendingPathComponent(stem.isEmpty ? "Report" : stem).appendingPathExtension(ext)
          do {
            try FileManager.default.copyItem(at: source, to: file)
            continuation.resume(returning: true)
          } catch {
            try? FileManager.default.removeItem(at: file)
            continuation.resume(returning: false)
          }
        }
      }
      if copied { return true }
    }
    if provider.hasItemConformingToTypeIdentifier(UTType.fileURL.identifier),
       let source = try? await provider.loadItem(forTypeIdentifier: UTType.fileURL.identifier) as? URL,
       source.isFileURL, supported.contains(source.pathExtension.lowercased()) {
      let access = source.startAccessingSecurityScopedResource()
      defer { if access { source.stopAccessingSecurityScopedResource() } }
      let target = destination.appendingPathComponent(source.lastPathComponent)
      do {
        try FileManager.default.copyItem(at: source, to: target)
        return true
      } catch {
        try? FileManager.default.removeItem(at: target)
      }
    }
    return false
  }

  private func sharedContainer() -> URL? {
    let preferred = Bundle.main.object(forInfoDictionaryKey: "AppGroupIdentifier") as? String
    var groups = [preferred].compactMap { $0 }
    groups += Bundle.main.object(forInfoDictionaryKey: "ALTAppGroups") as? [String] ?? []
    if let url = Bundle.main.url(forResource: "embedded", withExtension: "mobileprovision"),
       let data = try? Data(contentsOf: url),
       let text = String(data: data, encoding: .isoLatin1),
       let start = text.range(of: "<?xml"),
       let end = text.range(of: "</plist>", range: start.lowerBound..<text.endIndex),
       let xml = String(text[start.lowerBound..<end.upperBound]).data(using: .isoLatin1),
       let profile = try? PropertyListSerialization.propertyList(from: xml, format: nil) as? [String: Any],
       let entitlements = profile["Entitlements"] as? [String: Any] {
      groups += entitlements["com.apple.security.application-groups"] as? [String] ?? []
    }
    return groups
      .filter { group in preferred.map { group == $0 || group.hasPrefix($0 + ".") } ?? false }
      .lazy.compactMap { FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: $0) }
      .first
  }
}
