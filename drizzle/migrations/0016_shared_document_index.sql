CREATE EXTENSION IF NOT EXISTS vector;
--> statement-breakpoint
CREATE TABLE "document_index_file" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"url" text NOT NULL,
	"file_name" text NOT NULL,
	"content_type" text NOT NULL,
	"content_hash" text NOT NULL,
	"embedding_model" text NOT NULL,
	"chunking_version" text NOT NULL,
	"index_key" text NOT NULL,
	"status" text DEFAULT 'indexing' NOT NULL,
	"chunk_count" integer DEFAULT 0 NOT NULL,
	"error" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "document_index_chunk" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"file_id" text NOT NULL,
	"chunk_index" integer NOT NULL,
	"content" text NOT NULL,
	"embedding" vector(768) NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "document_index_file" ADD CONSTRAINT "document_index_file_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "document_index_chunk" ADD CONSTRAINT "document_index_chunk_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "document_index_chunk" ADD CONSTRAINT "document_index_chunk_file_id_document_index_file_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."document_index_file"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX "documentIndexFile_userUrlConfig_unique" ON "document_index_file" USING btree ("user_id","url","embedding_model","chunking_version");
--> statement-breakpoint
CREATE INDEX "documentIndexFile_userStatus_idx" ON "document_index_file" USING btree ("user_id","status");
--> statement-breakpoint
CREATE INDEX "documentIndexFile_userIndexKey_idx" ON "document_index_file" USING btree ("user_id","index_key");
--> statement-breakpoint
CREATE UNIQUE INDEX "documentIndexChunk_fileChunk_unique" ON "document_index_chunk" USING btree ("file_id","chunk_index");
--> statement-breakpoint
CREATE INDEX "documentIndexChunk_userFile_idx" ON "document_index_chunk" USING btree ("user_id","file_id");
