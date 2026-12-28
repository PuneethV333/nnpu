-- ReportCard was removed from the Prisma schema in 7bf66c6, but the initial
-- migration still created the table and enum. Drop them so migration history
-- matches the current schema. This permanently deletes any existing ReportCard
-- rows; the feature is removed and the table was left only as historical drift.
DROP TABLE IF EXISTS "ReportCard";
DROP TYPE IF EXISTS "ReportCardStatus";
