import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';

// The error contract of variamos-security: `{ errorCode, message }`

export const badRequest = (message: string) =>
  new BadRequestException({ errorCode: 400, message });

export const forbidden = (message: string) =>
  new ForbiddenException({ errorCode: 403, message });

export const notFound = (message: string) =>
  new NotFoundException({ errorCode: 404, message });

export const conflict = (message: string) =>
  new ConflictException({ errorCode: 409, message });

/** A positive integer, from a path (text) or a body (number or text). */
export const positiveId = (value: unknown): number | null => {
  const text = typeof value === 'number' ? String(value) : value;
  if (typeof text !== 'string' || !/^\d{1,9}$/.test(text)) {
    return null;
  }
  return Number(text) || null;
};
