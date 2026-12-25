import { Column, Entity, PrimaryColumn } from 'typeorm';

/**
 * The link of an account with a language, in the table
 * `variamos.user_language` that the languages service owns. This service
 * only reads it.
 */
@Entity()
export class UserLanguage {
  @PrimaryColumn({ name: 'user_id', type: 'text' })
  userId: string;

  @PrimaryColumn({ name: 'language_id', type: 'text' })
  languageId: string;

  @Column({ name: 'access_level', type: 'varchar', length: 10 })
  accessLevel: string; // OWNER, SHARED
}
