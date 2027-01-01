import { IsIn, IsOptional, IsString, Length, Matches } from "class-validator";
import type { ConnectorKind } from "../database/entities";

export class CreateSiteDto {
  @IsString() @Length(2, 120) name!: string;
  @IsString() @Length(2, 60) @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/) slug!: string;
  @IsOptional() @IsString() @Length(2, 240) location?: string;
}

export class CreateConnectorDto {
  @IsString() @Length(2, 120) name!: string;
  @IsString() @Length(36, 36) siteId!: string;
  @IsIn(["linux_go", "mikrotik_routeros"]) kind!: ConnectorKind;
}

export class EnrollConnectorDto {
  @IsString() @Length(40, 128) bootstrapToken!: string;
  @IsOptional() @IsString() @Length(1, 40) agentVersion?: string;
}

export class IssueConnectorCertificateDto {
  @IsString() @Length(40, 128) certificateToken!: string;
  @IsString() @Length(100, 16384) @Matches(/^-----BEGIN CERTIFICATE REQUEST-----[\\s\\S]+-----END CERTIFICATE REQUEST-----\\s*$/) csr!: string;
}

export class UpdateSiteDto {
  @IsOptional() @IsString() @Length(2, 120) name?: string;
  @IsOptional() @IsString() @Length(2, 60) @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/) slug?: string;
  @IsOptional() @IsString() @Length(2, 240) location?: string | null;
  @IsOptional() @IsIn(["active", "suspended"]) status?: "active" | "suspended";
}
