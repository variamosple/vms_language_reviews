import { Column, Entity, PrimaryColumn } from 'typeorm';

/**
 * A language, in the table `variamos.language` that the languages service
 * owns. This service only reads it.
 */
@Entity()
export class Language {
  // A text column, although the identifiers are numbers
  @PrimaryColumn({ type: 'text' })
  id: string;

  @Column({ type: 'text', nullable: true })
  stateAccept: string | null; // PENDING, ACTIVE, DELETED
}
