import { Injectable } from "@nestjs/common";
import { Algorithm, hash as argon2Hash, verify as argon2Verify } from "@node-rs/argon2";

@Injectable()
export class PasswordService {
  hash(password: string): Promise<string> {
    return argon2Hash(password, { algorithm: Algorithm.Argon2id });
  }
  verify(hash: string, password: string): Promise<boolean> {
    return argon2Verify(hash, password);
  }
}
