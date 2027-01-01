import { IsIn, IsOptional, IsString, Length } from "class-validator";
import { DEVICE_VENDORS, MANAGEMENT_PROTOCOLS, type DeviceVendor, type ManagementProtocol } from "../database/entities";
export class CreateDeviceDto {
 @IsString() @Length(2,120) name!:string;
 @IsString() @Length(36,36) siteId!:string;
 @IsOptional() @IsString() @Length(36,36) connectorId?:string;
 @IsIn(DEVICE_VENDORS) vendor!:DeviceVendor;
 @IsOptional() @IsString() @Length(1,120) model?:string;
 @IsOptional() @IsString() @Length(1,80) firmwareVersion?:string;
 @IsIn(MANAGEMENT_PROTOCOLS) managementProtocol!:ManagementProtocol;
 @IsOptional() @IsString() @Length(1,255) managementAddress?:string;
}
export class UpdateDeviceDto {
 @IsOptional() @IsString() @Length(2,120) name?:string;
 @IsOptional() @IsString() @Length(1,120) model?:string | null;
 @IsOptional() @IsString() @Length(1,80) firmwareVersion?:string | null;
 @IsOptional() @IsIn(MANAGEMENT_PROTOCOLS) managementProtocol?:ManagementProtocol;
 @IsOptional() @IsString() @Length(1,255) managementAddress?:string | null;
}
