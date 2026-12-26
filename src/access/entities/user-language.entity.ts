import { Column, Entity, PrimaryColumn } from 'typeorm';

/**
 * The link of an account with a language, through the view
 * `variamos.pub_user_language` on the table of the languages service. This
 * service only reads it.
 */
@Entity('pub_user_language', { schema: 'variamos', synchronize: false })
export class UserLanguage {
  @PrimaryColumn({ name: 'user_id', type: 'text' })
  userId: string;

  @PrimaryColumn({ name: 'language_id', type: 'text' })
  languageId: string;

  @Column({ name: 'access_level', type: 'varchar', length: 10 })
  accessLevel: string; // OWNER, SHARED
}
