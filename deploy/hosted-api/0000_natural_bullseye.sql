CREATE TABLE `midad_documents` (
	`owner` text NOT NULL,
	`id` text NOT NULL,
	`sha256` text NOT NULL,
	`title` text NOT NULL,
	`filename` text NOT NULL,
	`pages` integer NOT NULL,
	`bytes` integer NOT NULL,
	`language` text NOT NULL,
	`created` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`error` text DEFAULT '' NOT NULL,
	`outline` text DEFAULT '[]' NOT NULL,
	`source` text DEFAULT '{}' NOT NULL,
	`file_key` text NOT NULL,
	PRIMARY KEY(`owner`, `id`)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `documents_owner_hash` ON `midad_documents` (`owner`,`sha256`);--> statement-breakpoint
CREATE TABLE `midad_pages` (
	`owner` text NOT NULL,
	`document_id` text NOT NULL,
	`page` integer NOT NULL,
	`text` text DEFAULT '' NOT NULL,
	`original_text` text DEFAULT '' NOT NULL,
	`normalized` text DEFAULT '' NOT NULL,
	`source` text DEFAULT 'pending' NOT NULL,
	`confidence` real,
	`reviewed` integer DEFAULT 0 NOT NULL,
	`revision` integer DEFAULT 0 NOT NULL,
	`layout` text DEFAULT '{}' NOT NULL,
	`engine` text DEFAULT '' NOT NULL,
	`seconds` real,
	`error` text DEFAULT '' NOT NULL,
	`updated` text NOT NULL,
	PRIMARY KEY(`owner`, `document_id`, `page`)
);
--> statement-breakpoint
CREATE INDEX `pages_owner_document` ON `midad_pages` (`owner`,`document_id`);--> statement-breakpoint
CREATE TABLE `midad_revisions` (
	`owner` text NOT NULL,
	`document_id` text NOT NULL,
	`page` integer NOT NULL,
	`revision` integer NOT NULL,
	`text` text NOT NULL,
	`reviewed` integer NOT NULL,
	`at` text NOT NULL,
	PRIMARY KEY(`owner`, `document_id`, `page`, `revision`)
);
--> statement-breakpoint
CREATE TABLE `midad_study` (
	`owner` text PRIMARY KEY NOT NULL,
	`state` text,
	`revision` integer DEFAULT 0 NOT NULL,
	`updated` text NOT NULL
);
