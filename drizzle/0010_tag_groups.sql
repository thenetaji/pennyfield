CREATE TABLE `tag_groups` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`exclusive` integer DEFAULT true NOT NULL,
	`default_tag_id` text,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tag_groups_name_unique` ON `tag_groups` (`name`);--> statement-breakpoint
ALTER TABLE `tags` ADD `group_id` text REFERENCES tag_groups(id) ON UPDATE no action ON DELETE set null;--> statement-breakpoint
CREATE INDEX `tags_group_idx` ON `tags` (`group_id`);