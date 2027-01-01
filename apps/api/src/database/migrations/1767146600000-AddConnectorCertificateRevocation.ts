import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class AddConnectorCertificateRevocation1767146600000 implements MigrationInterface {
  name = "AddConnectorCertificateRevocation1767146600000";

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn("edge_connectors", new TableColumn({
      name: "certificate_revocation_status", type: "varchar", length: "16", isNullable: true
    }));
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn("edge_connectors", "certificate_revocation_status");
  }
}
