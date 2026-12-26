import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ReviewersModule } from './reviewers/reviewers.module';
import { LanguagereviewsModule } from './languagereviews/languagereviews.module';
import { CommentsModule } from './comments/comments.module';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LanguageReview } from './languagereviews/entities/languagereview.entity';
import { Reviewer } from './reviewers/entities/reviewer.entity';
import { Comment } from './comments/entities/comment.entity';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { UsersModule } from './users/users.module';
import { User } from './users/entities/user.entity';
import { Language } from './access/entities/language.entity';
import { UserLanguage } from './access/entities/user-language.entity';
import { SessionGuard } from './auth/session.guard';

function requireConfig(configService: ConfigService, key: string): string {
  const value = configService.get<string>(key);
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

@Module({
  imports: [
    ConfigModule.forRoot(),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        type: 'postgres',
        host: requireConfig(configService, 'DB_HOST'),
        port: configService.get('DB_PORT') || 5432,
        username: requireConfig(configService, 'DB_USER'),
        password: requireConfig(configService, 'DB_PASSWORD'),
        database: configService.get('DB_DATABASE') || 'VariamosDB',
        // The schema of the tables of this service. No default: a wrong one
        // would start, answer /health, and fail on every review.
        schema: requireConfig(configService, 'DB_SCHEMA'),
        ssl: configService.get('DB_SSL') === 'true',
        synchronize: false,
        entities: [
          LanguageReview,
          Reviewer,
          Comment,
          User,
          Language,
          UserLanguage,
        ],
      }),
      inject: [ConfigService],
    }),
    ReviewersModule,
    LanguagereviewsModule,
    CommentsModule,
    UsersModule,
  ],
  controllers: [AppController],
  // Every route needs a session, except those marked @Public() (/health)
  providers: [AppService, { provide: APP_GUARD, useClass: SessionGuard }],
})
export class AppModule {}
