import { Column, Entity, PrimaryColumn } from 'typeorm';

/**
 * A language, through the view `variamos.pub_language` on the table of the
 * languages service. This service only reads it: it cannot lock a row of it.
 */
@Entity('pub_language', { schema: 'variamos', synchronize: false })
export class Language {
  // A text column, although the identifiers are numbers
  @PrimaryColumn({ type: 'text' })
  id: string;

  @Column({ type: 'text', nullable: true })
  stateAccept: string | null; // PENDING, ACTIVE, DELETED
}
