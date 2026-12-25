import { Module } from '@nestjs/common';
import { CommentsService } from './comments.service';
import { CommentsController } from './comments.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccessModule } from '../access/access.module';
import { LanguagereviewsModule } from '../languagereviews/languagereviews.module';
import { Comment } from './entities/comment.entity';

@Module({
  imports: [
    AccessModule,
    LanguagereviewsModule,
    TypeOrmModule.forFeature([Comment]),
  ],
  exports: [TypeOrmModule],
  controllers: [CommentsController],
  providers: [CommentsService],
})
export class CommentsModule {}
