import { Module } from '@nestjs/common';
import { AppConstants } from './app.constants';

@Module({
  providers: [AppConstants],
  exports: [AppConstants],
})
export class ConstantsModule {}
