import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class AddConnectorCertificateChallenges1767146500000 implements MigrationInterface {
  name = "AddConnectorCertificateChallenges1767146500000";

  async up(queryRunner: QueryRunner): Promise<void> {
    const dateType = queryRunner.connection.options.type === "better-sqlite3" ? "datetime" : "timestamp";
    await queryRunner.addColumns("connector_enrollment_tokens", [
      new TableColumn({ name: "certificate_token_hash", type: "varchar", length: "64", isNullable: true, isUnique: true }),
      new TableColumn({ name: "certificate_token_expires_at", type: dateType, isNullable: true }),
      new TableColumn({ name: "certificate_token_consumed_at", type: dateType, isNullable: true })
    ]);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn("connector_enrollment_tokens", "certificate_token_consumed_at");
    await queryRunner.dropColumn("connector_enrollment_tokens", "certificate_token_expires_at");
    await queryRunner.dropColumn("connector_enrollment_tokens", "certificate_token_hash");
  }
}
