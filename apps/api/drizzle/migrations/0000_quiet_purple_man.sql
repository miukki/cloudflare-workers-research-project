CREATE TABLE `pathways` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`condition` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`content` text NOT NULL,
	`updated_at` integer NOT NULL
);
