ALTER TABLE "chat_participants" ADD COLUMN "created_at" timestamp DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "chat_participants" ADD COLUMN "last_message_text" text;