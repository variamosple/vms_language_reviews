import { Module } from '@nestjs/common';
import { LanguagereviewsService } from './languagereviews.service';
import { LanguagereviewsController } from './languagereviews.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccessModule } from '../access/access.module';
import { LanguageReview } from './entities/languagereview.entity';

@Module({
  imports: [AccessModule, TypeOrmModule.forFeature([LanguageReview])],
  exports: [TypeOrmModule, LanguagereviewsService],
  controllers: [LanguagereviewsController],
  providers: [LanguagereviewsService],
})
export class LanguagereviewsModule {}
