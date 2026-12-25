# VariaMos Language Review Microservice

## Description

The Language Review Microservice is used to potentiate the capabilities of the VariaMos language manager.

## Installation

```bash
$ yarn install
```

## Running the app

```bash
# development
$ yarn run start

# watch mode
$ yarn run start:dev

# production mode
$ yarn run start:prod
```

## Test

```bash
# unit tests
$ yarn run test

# e2e tests
$ yarn run test:e2e

# test coverage
$ yarn run test:cov
```

## Postman Collection

Check the postman collection stored on `docs/postman` to see all the API services this microservices exposes.

## Who can do what

Every route but `/health` needs a session of the platform. On the review of a
language, its reviewers and its comments (`src/access/review-rules.ts`):

| Action | Owner of the language | Collaborator, assigned reviewer | Director |
| --- | --- | --- | --- |
| Read one | yes | yes | yes |
| List those of every language | no | no | yes |
| Start or delete a review, choose its reviewers | yes | no | yes |
| Add a comment, open or solve one | yes | yes | yes |
| Approve or reject a review, delete a comment | no | no | yes |

- The director is known by the permissions `languages::get::all` (read) and
  `languages::publish::pending` (the rest); the owner and the collaborators by
  `variamos.user_language`; a reviewer by the address of an active account.
- Any other account gets 403, or 404 when it does not see the language.
- The author and the date of a comment, and the owner of a review, are set by
  the service: these fields of the body are ignored.
- A review that still has reviewers or comments is not deleted (409).
