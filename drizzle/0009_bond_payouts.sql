ALTER TABLE `investment_payouts` ADD `sale_id` text;--> statement-breakpoint
ALTER TABLE `investment_payouts` ADD `automatic` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `investments` ADD `auto_account_id` text;--> statement-breakpoint
ALTER TABLE `investments` ADD `auto_from` text;--> statement-breakpoint
ALTER TABLE `investments` ADD `withholding_percent` real DEFAULT 0 NOT NULL;