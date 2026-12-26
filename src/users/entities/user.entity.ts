import { Column, Entity, PrimaryColumn } from 'typeorm';

/**
 * An account of the platform, through the view `variamos.pub_user` that
 * publishes these columns of the accounts of the admin service. This service
 * has no right on the table, and only reads the view.
 */
@Entity('pub_user', { schema: 'variamos', synchronize: false })
export class User {
  @PrimaryColumn({ type: 'text' })
  id: string;

  @Column({ type: 'text' })
  name: string;

  @Column({ type: 'text' })
  email: string;

  @Column({ name: 'is_enabled', type: 'boolean' })
  isEnabled: boolean;

  @Column({ name: 'is_deleted', type: 'boolean' })
  isDeleted: boolean;
}
