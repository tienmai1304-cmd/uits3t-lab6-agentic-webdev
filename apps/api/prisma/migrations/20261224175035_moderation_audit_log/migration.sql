-- CreateEnum
CREATE TYPE "moderation_action" AS ENUM ('post_hide', 'post_restore', 'post_change_failed');

-- CreateTable
CREATE TABLE "moderation_audit_log" (
    "id" BIGSERIAL NOT NULL,
    "actor_uid" VARCHAR(128) NOT NULL,
    "action" "moderation_action" NOT NULL,
    "target_id" VARCHAR(64) NOT NULL,
    "reason" VARCHAR(280) NOT NULL,
    "action_timestamp" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "moderation_audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "moderation_audit_log_target_id_action_timestamp_idx" ON "moderation_audit_log"("target_id", "action_timestamp");

-- CreateIndex
CREATE INDEX "moderation_audit_log_actor_uid_idx" ON "moderation_audit_log"("actor_uid");

-- AddForeignKey
ALTER TABLE "moderation_audit_log" ADD CONSTRAINT "moderation_audit_log_actor_uid_fkey" FOREIGN KEY ("actor_uid") REFERENCES "users"("uid") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Append-only. Prisma cannot express triggers, so this part is written by hand.
-- It also stops mistakes in this app and in psql. The owner of the table could still drop the triggers.
CREATE FUNCTION "refuse_audit_log_change"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'moderation_audit_log is append-only: % is not allowed', TG_OP;
END;
$$;

CREATE TRIGGER "moderation_audit_log_append_only"
  BEFORE UPDATE OR DELETE ON "moderation_audit_log"
  FOR EACH ROW EXECUTE FUNCTION "refuse_audit_log_change"();

CREATE TRIGGER "moderation_audit_log_no_truncate"
  BEFORE TRUNCATE ON "moderation_audit_log"
  FOR EACH STATEMENT EXECUTE FUNCTION "refuse_audit_log_change"();
