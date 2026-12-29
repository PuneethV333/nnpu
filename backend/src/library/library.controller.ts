import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '@/auth/decorators/current-user.decorator';
import { Roles } from '@/auth/decorators/roles.decorator';
import { JwtAuthGuard } from '@/auth/guard/jwt-auth.guard';
import { RolesGuard } from '@/auth/guard/roles.guard';
import type { JwtPayload } from '@/auth/types/jwt-payload.type';
import { IdParamDto } from '@/common/dto/id-param.dto';
import {
  BookCopyParamDto,
  BookQueryDto,
  BorrowerQueryDto,
  CreateBookCopyDto,
  CreateBookDto,
  CreateCategoryDto,
  CreateLibraryPolicyDto,
  CreateLoanDto,
  CreateReservationDto,
  FineQueryDto,
  LibrarianUserParamDto,
  LoanQueryDto,
  MarkLoanLostDto,
  MyLoanQueryDto,
  PayFineDto,
  ReturnLoanDto,
  SetLibrarianDto,
  UpdateBookCopyDto,
  UpdateBookDto,
  UpdateCategoryDto,
  UpdateLibraryPolicyDto,
  WaiveFineDto,
} from './dto';
import { LibraryAccessGuard } from './library-access.guard';
import { LibraryGuard } from './library.guard';
import { LibraryService } from './library.service';

@ApiTags('library')
@ApiBearerAuth()
@Controller('library')
export class LibraryController {
  constructor(private readonly libraryService: LibraryService) {}

  // ───────────────────── librarians (Admin only) ─────────────────────

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Admin')
  @Patch('librarians/:userId')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @ApiOperation({
    summary:
      'Grant or revoke library-staff access on an active teacher (admin only)',
  })
  setLibrarian(
    @Param() params: LibrarianUserParamDto,
    @Body() dto: SetLibrarianDto,
  ) {
    return this.libraryService.setLibrarian(params.userId, dto);
  }

  // ───────────────────────────── borrowers ─────────────────────────────

  @UseGuards(JwtAuthGuard, LibraryGuard)
  @Get('borrowers')
  @ApiOperation({
    summary:
      'Search active student and teacher borrowers across all sections (library staff)',
  })
  listBorrowers(@Query() query: BorrowerQueryDto) {
    return this.libraryService.listBorrowers(query);
  }

  // ───────────────────────────── categories ─────────────────────────────

  @UseGuards(JwtAuthGuard, LibraryGuard)
  @Get('categories')
  listCategories() {
    return this.libraryService.listCategories();
  }

  @UseGuards(JwtAuthGuard, LibraryGuard)
  @Get('categories/:id')
  getCategory(@Param() params: IdParamDto) {
    return this.libraryService.getCategory(params.id);
  }

  @UseGuards(JwtAuthGuard, LibraryGuard)
  @Post('categories')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @ApiOperation({ summary: 'Create a book category (library staff)' })
  createCategory(@Body() dto: CreateCategoryDto) {
    return this.libraryService.createCategory(dto);
  }

  @UseGuards(JwtAuthGuard, LibraryGuard)
  @Patch('categories/:id')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  updateCategory(@Param() params: IdParamDto, @Body() dto: UpdateCategoryDto) {
    return this.libraryService.updateCategory(params.id, dto);
  }

  @UseGuards(JwtAuthGuard, LibraryGuard)
  @Delete('categories/:id')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  deleteCategory(@Param() params: IdParamDto) {
    return this.libraryService.deleteCategory(params.id);
  }

  // ─────────────────────────────── books ───────────────────────────────

  @UseGuards(JwtAuthGuard, LibraryAccessGuard)
  @Get('books')
  @ApiOperation({
    summary:
      'Search the catalogue by title, author or ISBN (students, library staff)',
  })
  searchBooks(@Query() query: BookQueryDto) {
    return this.libraryService.searchBooks(query);
  }

  @UseGuards(JwtAuthGuard, LibraryGuard)
  @Post('books')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @ApiOperation({ summary: 'Add a book title (library staff)' })
  createBook(@Body() dto: CreateBookDto) {
    return this.libraryService.createBook(dto);
  }

  @UseGuards(JwtAuthGuard, LibraryAccessGuard)
  @Get('books/:id')
  getBook(@Param() params: IdParamDto) {
    return this.libraryService.getBook(params.id);
  }

  @UseGuards(JwtAuthGuard, LibraryGuard)
  @Patch('books/:id')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  updateBook(@Param() params: IdParamDto, @Body() dto: UpdateBookDto) {
    return this.libraryService.updateBook(params.id, dto);
  }

  @UseGuards(JwtAuthGuard, LibraryGuard)
  @Delete('books/:id')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  deleteBook(@Param() params: IdParamDto) {
    return this.libraryService.deleteBook(params.id);
  }

  // ─────────────────────────────── copies ───────────────────────────────

  @UseGuards(JwtAuthGuard, LibraryGuard)
  @Get('books/:id/copies')
  listCopies(@Param() params: IdParamDto) {
    return this.libraryService.listCopies(params.id);
  }

  @UseGuards(JwtAuthGuard, LibraryGuard)
  @Post('books/:id/copies')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @ApiOperation({
    summary:
      'Add a physical copy; if a reservation is waiting it is immediately held for the oldest waiter',
  })
  createCopy(@Param() params: IdParamDto, @Body() dto: CreateBookCopyDto) {
    return this.libraryService.createCopy(params.id, dto);
  }

  @UseGuards(JwtAuthGuard, LibraryGuard)
  @Patch('books/:id/copies/:copyId')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @ApiOperation({
    summary:
      'Edit a copy or repair/damage/withdraw it; setting Available wakes the oldest waiting reservation',
  })
  updateCopy(
    @Param() params: BookCopyParamDto,
    @Body() dto: UpdateBookCopyDto,
  ) {
    return this.libraryService.updateCopy(params.id, params.copyId, dto);
  }

  @UseGuards(JwtAuthGuard, LibraryGuard)
  @Delete('books/:id/copies/:copyId')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  deleteCopy(@Param() params: BookCopyParamDto) {
    return this.libraryService.deleteCopy(params.id, params.copyId);
  }

  // ────────────────────────────── policies ──────────────────────────────

  // Policy reads and writes are Admin-only: the Admin screen edits these
  // rules, while a librarian only runs the counter and sees the policy that
  // applies at issue time.
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Admin')
  @Get('policies')
  listPolicies() {
    return this.libraryService.listPolicies();
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Admin')
  @Get('policies/:id')
  getPolicy(@Param() params: IdParamDto) {
    return this.libraryService.getPolicy(params.id);
  }

  // Policy writes are Admin-only: a librarian can run the counter, but
  // changing loan length, limits, or fines is a school-level decision.
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Admin')
  @Post('policies')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @ApiOperation({
    summary: 'Create a borrowing policy for a role (admin only)',
  })
  createPolicy(@Body() dto: CreateLibraryPolicyDto) {
    return this.libraryService.createPolicy(dto);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Admin')
  @Patch('policies/:id')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  updatePolicy(
    @Param() params: IdParamDto,
    @Body() dto: UpdateLibraryPolicyDto,
  ) {
    return this.libraryService.updatePolicy(params.id, dto);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Admin')
  @Delete('policies/:id')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  deletePolicy(@Param() params: IdParamDto) {
    return this.libraryService.deletePolicy(params.id);
  }

  // ─────────────────────────────── loans ───────────────────────────────

  @UseGuards(JwtAuthGuard, LibraryGuard)
  @Post('loans')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @ApiOperation({
    summary:
      'Issue the copy (by accession number) to a borrower; actor is taken from the JWT, never the body',
  })
  issueLoan(@Body() dto: CreateLoanDto, @CurrentUser() user: JwtPayload) {
    return this.libraryService.issueLoan(dto, user);
  }

  // Literal `me/*` routes are declared before any parameterised loan routes
  // that could swallow them. There is no GET loans/:id today, but keeping the
  // literal routes first avoids that trap if one is ever added.
  @UseGuards(JwtAuthGuard, LibraryAccessGuard)
  @Get('me/loans')
  listMyLoans(@CurrentUser() user: JwtPayload, @Query() query: MyLoanQueryDto) {
    return this.libraryService.listMyLoans(user, query);
  }

  @UseGuards(JwtAuthGuard, LibraryGuard)
  @Get('loans')
  @ApiOperation({
    summary: 'List loans filtered by borrower, active state or overdue state',
  })
  listLoans(@Query() query: LoanQueryDto) {
    return this.libraryService.listLoans(query);
  }

  @UseGuards(JwtAuthGuard, LibraryGuard)
  @Post('loans/:id/return')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @ApiOperation({
    summary:
      'Return a copy; creates overdue/damage fines and gives the copy to the oldest waiter',
  })
  returnLoan(
    @Param() params: IdParamDto,
    @Body() dto: ReturnLoanDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.libraryService.returnLoan(params.id, dto, user);
  }

  @UseGuards(JwtAuthGuard, LibraryGuard)
  @Post('loans/:id/renew')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @ApiOperation({ summary: 'Renew an active, non-overdue loan' })
  renewLoan(@Param() params: IdParamDto) {
    return this.libraryService.renewLoan(params.id);
  }

  @UseGuards(JwtAuthGuard, LibraryGuard)
  @Post('loans/:id/lost')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @ApiOperation({
    summary:
      'Mark a copy lost and close the loan; creates overdue and lost fines',
  })
  markLoanLost(
    @Param() params: IdParamDto,
    @Body() dto: MarkLoanLostDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.libraryService.markLoanLost(params.id, dto, user);
  }

  // ─────────────────────────── reservations ───────────────────────────

  @UseGuards(JwtAuthGuard, LibraryAccessGuard)
  @Post('reservations')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @ApiOperation({
    summary:
      'Reserve a title when no copy is available; the caller is the JWT user',
  })
  createReservation(
    @Body() dto: CreateReservationDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.libraryService.createReservation(dto, user);
  }

  @UseGuards(JwtAuthGuard, LibraryAccessGuard)
  @Get('me/reservations')
  listMyReservations(@CurrentUser() user: JwtPayload) {
    return this.libraryService.listMyReservations(user);
  }

  @UseGuards(JwtAuthGuard, LibraryAccessGuard)
  @Delete('reservations/:id')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @ApiOperation({
    summary:
      'Cancel one of the caller’s own open reservations; ownership is enforced from the JWT',
  })
  cancelReservation(
    @Param() params: IdParamDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.libraryService.cancelReservation(params.id, user);
  }

  // ─────────────────────────────── fines ───────────────────────────────

  @UseGuards(JwtAuthGuard, LibraryGuard)
  @Get('fines')
  listFines(@Query() query: FineQueryDto) {
    return this.libraryService.listFines(query);
  }

  @UseGuards(JwtAuthGuard, LibraryAccessGuard)
  @Get('me/fines')
  listMyFines(@CurrentUser() user: JwtPayload, @Query() query: FineQueryDto) {
    return this.libraryService.listMyFines(user, query);
  }

  @UseGuards(JwtAuthGuard, LibraryGuard)
  @Post('fines/:id/pay')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @ApiOperation({ summary: 'Record a cash payment of a pending fine' })
  payFine(
    @Param() params: IdParamDto,
    @Body() dto: PayFineDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.libraryService.payFine(params.id, dto.note, user);
  }

  @UseGuards(JwtAuthGuard, LibraryGuard)
  @Post('fines/:id/waive')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @ApiOperation({ summary: 'Waive a pending fine with a required note' })
  waiveFine(
    @Param() params: IdParamDto,
    @Body() dto: WaiveFineDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.libraryService.waiveFine(params.id, dto.note, user);
  }
}
