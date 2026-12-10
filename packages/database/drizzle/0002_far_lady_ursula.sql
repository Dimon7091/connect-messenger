DROP INDEX "idx_messages_chat_timestamp";--> statement-breakpoint
ALTER TABLE "chat_participants" ADD COLUMN "cleared_before_message_id" bigint;--> statement-breakpoint
CREATE INDEX "idx_messages_chat_timestamp" ON "messages" USING btree ("chat_id","timestamp");