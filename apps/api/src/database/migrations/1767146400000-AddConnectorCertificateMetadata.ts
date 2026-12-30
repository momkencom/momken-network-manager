import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class AddConnectorCertificateMetadata1767146400000 implements MigrationInterface {
  name = "AddConnectorCertificateMetadata1767146400000";

  async up(queryRunner: QueryRunner): Promise<void> {
    const dateType = queryRunner.connection.options.type === "better-sqlite3" ? "datetime" : "timestamp";
    await queryRunner.addColumns("edge_connectors", [
      new TableColumn({ name: "certificate_serial_number", type: "varchar", length: "128", isNullable: true }),
      new TableColumn({ name: "certificate_expires_at", type: dateType, isNullable: true }),
      new TableColumn({ name: "certificate_issued_at", type: dateType, isNullable: true })
    ]);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn("edge_connectors", "certificate_issued_at");
    await queryRunner.dropColumn("edge_connectors", "certificate_expires_at");
    await queryRunner.dropColumn("edge_connectors", "certificate_serial_number");
  }
}
