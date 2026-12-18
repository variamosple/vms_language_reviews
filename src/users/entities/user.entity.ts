import { Column, Entity, PrimaryColumn } from 'typeorm';

/**
 * An account of the platform, in the table `variamos.user` shared with the
 * admin service, which owns it. This service only reads it.
 */
@Entity()
export class User {
  @PrimaryColumn({ type: 'text' })
  id: string;

  @Column({ type: 'text' })
  user: string;

  @Column({ type: 'text' })
  name: string;

  @Column({ type: 'text' })
  email: string;

  @Column({ name: 'is_enabled', type: 'boolean' })
  isEnabled: boolean;

  @Column({ name: 'is_deleted', type: 'boolean' })
  isDeleted: boolean;
}
