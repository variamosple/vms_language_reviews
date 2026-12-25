import type { SessionUser } from '@variamosple/variamos-security';

export type Actor = Pick<SessionUser, 'id' | 'permissions'>;

/** Held by the language director and by the administrator. */
export const VIEW_ALL_PERMISSION = 'languages::get::all';
export const MODERATE_PERMISSION = 'languages::publish::pending';

/**
 * - `read`: the review, its reviewers and its comments;
 * - `comment`: add a comment, open or solve one;
 * - `manage`: start or delete a review, choose its reviewers;
 * - `moderate`: approve or reject a review, delete a comment.
 */
export type ReviewAction = 'read' | 'comment' | 'manage' | 'moderate';

/** What the database says of an account and of the language of a review. */
export interface LanguageLink {
  /** `language.stateAccept`; undefined when there is no such language. */
  state?: string | null;
  /** The level of the account in `user_language`, or null. */
  accessLevel?: string | null;
  /** Whether the account is a reviewer of the language. */
  isReviewer?: boolean;
}

export type Decision = 'allow' | 'forbidden' | 'hidden';

const holds = (actor: Actor | null | undefined, permission: string): boolean =>
  !!actor?.permissions?.includes(permission);

export const seesAllReviews = (actor: Actor | null | undefined): boolean =>
  holds(actor, VIEW_ALL_PERMISSION);

/**
 * The only decision on who does what with the review of a language.
 *
 * `hidden` (404) follows the visibility rule of the languages service
 * (`canViewLanguage`): an unknown, a deleted and a private language give the
 * same answer. Two differences: an assigned reviewer reaches the review of a
 * private language, and the director still reaches the review of a deleted
 * language, to clean it up.
 */
export const decide = (
  actor: Actor | null | undefined,
  { state, accessLevel, isReviewer }: LanguageLink,
  action: ReviewAction,
): Decision => {
  const viewsAll = seesAllReviews(actor);
  const moderates = holds(actor, MODERATE_PERMISSION);

  if (action === 'read' ? viewsAll : moderates) {
    return 'allow';
  }
  if (state === undefined || state === 'DELETED') {
    return 'hidden';
  }

  const level = accessLevel?.trim().toUpperCase();
  const isOwner = level === 'OWNER';
  const isParty = isOwner || level === 'SHARED' || !!isReviewer;
  const allowed =
    action === 'manage' ? isOwner : action !== 'moderate' && isParty;
  if (allowed) {
    return 'allow';
  }
  return state === 'ACTIVE' || isParty || viewsAll || moderates
    ? 'forbidden'
    : 'hidden';
};
