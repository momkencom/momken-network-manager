import { MigrationInterface, QueryRunner, Table, TableForeignKey, TableIndex } from "typeorm";
export class CreateDeviceInventory1767149000000 implements MigrationInterface {
 name="CreateDeviceInventory1767149000000";
 async up(q:QueryRunner):Promise<void>{
  const dt=q.connection.options.type==="better-sqlite3"?"datetime":"timestamp";
  await q.createTable(new Table({name:"network_devices",columns:[
   {name:"id",type:"varchar",length:"36",isPrimary:true},{name:"tenant_id",type:"varchar",length:"36"},
   {name:"site_id",type:"varchar",length:"36"},{name:"connector_id",type:"varchar",length:"36",isNullable:true},
   {name:"name",type:"varchar",length:"120"},{name:"vendor",type:"varchar",length:"32"},
   {name:"model",type:"varchar",length:"120",isNullable:true},{name:"firmware_version",type:"varchar",length:"80",isNullable:true},
   {name:"management_protocol",type:"varchar",length:"32"},{name:"management_address",type:"varchar",length:"255",isNullable:true},
   {name:"status",type:"varchar",length:"20",default:"'unknown'"},{name:"last_seen_at",type:dt,isNullable:true},
   {name:"created_at",type:dt,default:"CURRENT_TIMESTAMP"},{name:"updated_at",type:dt,default:"CURRENT_TIMESTAMP"}
  ]}));
  await q.createForeignKey("network_devices",new TableForeignKey({columnNames:["tenant_id"],referencedTableName:"tenants",referencedColumnNames:["id"],onDelete:"CASCADE"}));
  await q.createForeignKey("network_devices",new TableForeignKey({columnNames:["site_id"],referencedTableName:"sites",referencedColumnNames:["id"],onDelete:"CASCADE"}));
  await q.createForeignKey("network_devices",new TableForeignKey({columnNames:["connector_id"],referencedTableName:"edge_connectors",referencedColumnNames:["id"],onDelete:"SET NULL"}));
  await q.createIndex("network_devices",new TableIndex({name:"ix_network_devices_tenant_site",columnNames:["tenant_id","site_id"]}));
  await q.createIndex("network_devices",new TableIndex({name:"ix_network_devices_tenant_status",columnNames:["tenant_id","status"]}));
 }
 async down(q:QueryRunner):Promise<void>{await q.dropTable("network_devices",true);}
}