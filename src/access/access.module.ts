import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Reviewer } from '../reviewers/entities/reviewer.entity';
import { Language } from './entities/language.entity';
import { ReviewAccessService } from './review-access.service';

@Module({
  imports: [TypeOrmModule.forFeature([Language, Reviewer])],
  exports: [ReviewAccessService],
  providers: [ReviewAccessService],
})
export class AccessModule {}
