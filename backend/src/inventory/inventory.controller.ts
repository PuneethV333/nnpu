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
  AdjustInventoryDto,
  CreateInventoryCategoryDto,
  CreateInventoryItemDto,
  CreateInventoryLocationDto,
  InventoryAccountantParamDto,
  InventoryItemQueryDto,
  InventorySummaryQueryDto,
  InventoryTransactionQueryDto,
  IssueInventoryDto,
  MoveFromLocationDto,
  PlaceInLocationInventoryDto,
  PurchaseInventoryDto,
  ReturnInventoryDto,
  SendBackFromLocationDto,
  SetAccountantDto,
  SetLocationInChargeDto,
  ApproveWriteOffRequestDto,
  CreateInventoryFineDto,
  CreateWriteOffRequestDto,
  InventoryFineQueryDto,
  InventoryStudentQueryDto,
  PayInventoryFineDto,
  RejectWriteOffRequestDto,
  WaiveInventoryFineDto,
  UpdateInventoryCategoryDto,
  UpdateInventoryItemDto,
  UpdateInventoryLocationDto,
  WriteOffFromLocationDto,
  WriteOffInventoryDto,
  WriteOffRequestQueryDto,
} from './dto';
import { InventoryGuard } from './inventory.guard';
import { InventoryInChargeGuard } from './inventory-in-charge.guard';
import { InventoryService } from './inventory.service';

@ApiTags('inventory')
@ApiBearerAuth()
@Controller('inventory')
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  // ──────────────────── accountants (Admin only) ────────────────────

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Admin')
  @Patch('accountants/:userId')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @ApiOperation({
    summary:
      'Grant or revoke inventory-staff access on an active teacher (admin only)',
  })
  setAccountant(
    @Param() params: InventoryAccountantParamDto,
    @Body() dto: SetAccountantDto,
  ) {
    return this.inventoryService.setAccountant(params.userId, dto);
  }

  // ─────────────────────── lab in-charge (Admin only) ───────────────────────

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Admin')
  @Patch('locations/:id/in-charge')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @ApiOperation({
    summary:
      'Assign an active teacher as in charge of a room, or clear the assignment (admin only)',
  })
  setLocationInCharge(
    @Param() params: IdParamDto,
    @Body() dto: SetLocationInChargeDto,
  ) {
    return this.inventoryService.setLocationInCharge(params.id, dto);
  }

  // ──────────────────────── lab in-charge (own rooms) ────────────────────────

  @UseGuards(JwtAuthGuard, InventoryInChargeGuard)
  @Get('my-labs')
  @ApiOperation({
    summary: 'Rooms in charge of the caller, with item counts only',
  })
  listMyLabs(@CurrentUser() user: JwtPayload) {
    return this.inventoryService.listMyLabs(user);
  }

  @UseGuards(JwtAuthGuard, InventoryInChargeGuard)
  @Get('my-labs/requests')
  @ApiOperation({
    summary: "Write-off requests for the caller's rooms only",
  })
  listMyWriteOffRequests(@CurrentUser() user: JwtPayload) {
    return this.inventoryService.listMyWriteOffRequests(user);
  }

  @UseGuards(JwtAuthGuard, InventoryInChargeGuard)
  @Post('write-off-requests')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @ApiOperation({
    summary: "Report a broken or lost item in one of the caller's rooms",
  })
  createWriteOffRequest(
    @Body() dto: CreateWriteOffRequestDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.inventoryService.createWriteOffRequest(user, dto);
  }

  // ─────────────────── write-off requests (Admin/accountant) ───────────────────

  @UseGuards(JwtAuthGuard, InventoryGuard)
  @Get('write-off-requests')
  @ApiOperation({ summary: 'List room write-off requests for approvers' })
  listWriteOffRequests(@Query() query: WriteOffRequestQueryDto) {
    return this.inventoryService.listWriteOffRequests(query);
  }

  @UseGuards(JwtAuthGuard, InventoryGuard)
  @Post('write-off-requests/:id/approve')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @ApiOperation({
    summary:
      'Approve and apply a room write-off request (never your own request)',
  })
  approveWriteOffRequest(
    @Param() params: IdParamDto,
    @Body() dto: ApproveWriteOffRequestDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.inventoryService.approveWriteOffRequest(params.id, dto, user);
  }

  @UseGuards(JwtAuthGuard, InventoryGuard)
  @Post('write-off-requests/:id/reject')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @ApiOperation({
    summary: 'Reject a room write-off request with a required note',
  })
  rejectWriteOffRequest(
    @Param() params: IdParamDto,
    @Body() dto: RejectWriteOffRequestDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.inventoryService.rejectWriteOffRequest(params.id, dto, user);
  }

  @UseGuards(JwtAuthGuard, InventoryGuard)
  @Post('write-off-requests/:id/fine')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @ApiOperation({
    summary:
      'Add a student fine to an approved write-off request that has no active fine',
  })
  addFineToWriteOffRequest(
    @Param() params: IdParamDto,
    @Body() dto: CreateInventoryFineDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.inventoryService.addFineToWriteOffRequest(params.id, dto, user);
  }

  // ───────────────────────────── fines ─────────────────────────────

  @UseGuards(JwtAuthGuard, InventoryGuard)
  @Get('fines')
  @ApiOperation({
    summary: 'List student fines created from write-off reports',
  })
  listFines(@Query() query: InventoryFineQueryDto) {
    return this.inventoryService.listFines(query);
  }

  @UseGuards(JwtAuthGuard, InventoryGuard)
  @Post('fines/:id/pay')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @ApiOperation({ summary: 'Mark a pending inventory fine paid in cash' })
  payFine(
    @Param() params: IdParamDto,
    @Body() dto: PayInventoryFineDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.inventoryService.payFine(params.id, dto, user);
  }

  @UseGuards(JwtAuthGuard, InventoryGuard)
  @Post('fines/:id/waive')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @ApiOperation({
    summary: 'Waive a pending inventory fine with a required note',
  })
  waiveFine(
    @Param() params: IdParamDto,
    @Body() dto: WaiveInventoryFineDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.inventoryService.waiveFine(params.id, dto, user);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Student')
  @Get('my-fines')
  @ApiOperation({ summary: "The signed-in student's own inventory fines" })
  listMyFines(@CurrentUser() user: JwtPayload) {
    return this.inventoryService.listMyFines(user);
  }

  // ───────────────────────────── lookups ─────────────────────────────

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Admin', 'Teacher')
  @Get('students')
  @ApiOperation({
    summary:
      'Search active students available to fine (Admin and Teacher, matching the roster endpoint)',
  })
  searchStudents(@Query() query: InventoryStudentQueryDto) {
    return this.inventoryService.searchStudents(query);
  }

  @UseGuards(JwtAuthGuard, InventoryGuard)
  @Get('staff')
  @ApiOperation({
    summary: 'Active teachers and admins available as issue recipients',
  })
  listStaff() {
    return this.inventoryService.listStaff();
  }

  // ───────────────────────────── locations ─────────────────────────────

  @UseGuards(JwtAuthGuard, InventoryGuard)
  @Get('locations')
  @ApiOperation({ summary: 'Rooms/areas with held item counts' })
  listLocations() {
    return this.inventoryService.listLocations();
  }

  @UseGuards(JwtAuthGuard, InventoryGuard)
  @Post('locations')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  createLocation(@Body() dto: CreateInventoryLocationDto) {
    return this.inventoryService.createLocation(dto);
  }

  @UseGuards(JwtAuthGuard, InventoryGuard)
  @Get('locations/:id')
  getLocation(@Param() params: IdParamDto) {
    return this.inventoryService.getLocation(params.id);
  }

  @UseGuards(JwtAuthGuard, InventoryGuard)
  @Patch('locations/:id')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  updateLocation(
    @Param() params: IdParamDto,
    @Body() dto: UpdateInventoryLocationDto,
  ) {
    return this.inventoryService.updateLocation(params.id, dto);
  }

  @UseGuards(JwtAuthGuard, InventoryGuard)
  @Patch('locations/:id/deactivate')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  deactivateLocation(@Param() params: IdParamDto) {
    return this.inventoryService.deactivateLocation(params.id);
  }

  @UseGuards(JwtAuthGuard, InventoryGuard)
  @Patch('locations/:id/reactivate')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  reactivateLocation(@Param() params: IdParamDto) {
    return this.inventoryService.reactivateLocation(params.id);
  }

  @UseGuards(JwtAuthGuard, InventoryGuard)
  @Post('locations/:id/place')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  placeInLocation(
    @Param() params: IdParamDto,
    @Body() dto: PlaceInLocationInventoryDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.inventoryService.placeInLocation(params.id, dto, user);
  }

  @UseGuards(JwtAuthGuard, InventoryGuard)
  @Post('locations/:id/send-back')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  sendBackToStore(
    @Param() params: IdParamDto,
    @Body() dto: SendBackFromLocationDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.inventoryService.sendBackToStore(params.id, dto, user);
  }

  @UseGuards(JwtAuthGuard, InventoryGuard)
  @Post('locations/:id/move')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  moveFromLocation(
    @Param() params: IdParamDto,
    @Body() dto: MoveFromLocationDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.inventoryService.moveFromLocation(params.id, dto, user);
  }

  @UseGuards(JwtAuthGuard, InventoryGuard)
  @Post('locations/:id/write-off')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  writeOffFromLocation(
    @Param() params: IdParamDto,
    @Body() dto: WriteOffFromLocationDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.inventoryService.writeOffFromLocation(params.id, dto, user);
  }

  // ──────────────────────────── categories ────────────────────────────

  @UseGuards(JwtAuthGuard, InventoryGuard)
  @Get('categories')
  listCategories() {
    return this.inventoryService.listCategories();
  }

  @UseGuards(JwtAuthGuard, InventoryGuard)
  @Post('categories')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  createCategory(@Body() dto: CreateInventoryCategoryDto) {
    return this.inventoryService.createCategory(dto);
  }

  @UseGuards(JwtAuthGuard, InventoryGuard)
  @Patch('categories/:id')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  updateCategory(
    @Param() params: IdParamDto,
    @Body() dto: UpdateInventoryCategoryDto,
  ) {
    return this.inventoryService.updateCategory(params.id, dto);
  }

  @UseGuards(JwtAuthGuard, InventoryGuard)
  @Delete('categories/:id')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  deleteCategory(@Param() params: IdParamDto) {
    return this.inventoryService.deleteCategory(params.id);
  }

  // ─────────────────────────────── items ───────────────────────────────

  @UseGuards(JwtAuthGuard, InventoryGuard)
  @Get('items')
  listItems(@Query() query: InventoryItemQueryDto) {
    return this.inventoryService.listItems(query);
  }

  @UseGuards(JwtAuthGuard, InventoryGuard)
  @Post('items')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  createItem(@Body() dto: CreateInventoryItemDto) {
    return this.inventoryService.createItem(dto);
  }

  @UseGuards(JwtAuthGuard, InventoryGuard)
  @Get('items/:id')
  getItem(@Param() params: IdParamDto) {
    return this.inventoryService.getItem(params.id);
  }

  @UseGuards(JwtAuthGuard, InventoryGuard)
  @Patch('items/:id')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  updateItem(@Param() params: IdParamDto, @Body() dto: UpdateInventoryItemDto) {
    return this.inventoryService.updateItem(params.id, dto);
  }

  @UseGuards(JwtAuthGuard, InventoryGuard)
  @Patch('items/:id/deactivate')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  deactivateItem(@Param() params: IdParamDto) {
    return this.inventoryService.deactivateItem(params.id);
  }

  @UseGuards(JwtAuthGuard, InventoryGuard)
  @Patch('items/:id/reactivate')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  reactivateItem(@Param() params: IdParamDto) {
    return this.inventoryService.reactivateItem(params.id);
  }

  // ──────────────────────────── transactions ────────────────────────────

  @UseGuards(JwtAuthGuard, InventoryGuard)
  @Post('transactions/purchase')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  purchase(@Body() dto: PurchaseInventoryDto, @CurrentUser() user: JwtPayload) {
    return this.inventoryService.purchase(dto, user);
  }

  @UseGuards(JwtAuthGuard, InventoryGuard)
  @Post('transactions/issue')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  issue(@Body() dto: IssueInventoryDto, @CurrentUser() user: JwtPayload) {
    return this.inventoryService.issue(dto, user);
  }

  @UseGuards(JwtAuthGuard, InventoryGuard)
  @Post('transactions/return')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  returnItem(@Body() dto: ReturnInventoryDto, @CurrentUser() user: JwtPayload) {
    return this.inventoryService.returnTransaction(dto, user);
  }

  @UseGuards(JwtAuthGuard, InventoryGuard)
  @Post('transactions/write-off')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  writeOff(@Body() dto: WriteOffInventoryDto, @CurrentUser() user: JwtPayload) {
    return this.inventoryService.writeOff(dto, user);
  }

  @UseGuards(JwtAuthGuard, InventoryGuard)
  @Post('transactions/adjust')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  adjust(@Body() dto: AdjustInventoryDto, @CurrentUser() user: JwtPayload) {
    return this.inventoryService.adjust(dto, user);
  }

  @UseGuards(JwtAuthGuard, InventoryGuard)
  @Get('transactions')
  listTransactions(@Query() query: InventoryTransactionQueryDto) {
    return this.inventoryService.listTransactions(query);
  }

  @UseGuards(JwtAuthGuard, InventoryGuard)
  @Get('outstanding')
  listOutstanding() {
    return this.inventoryService.listOutstanding();
  }

  @UseGuards(JwtAuthGuard, InventoryGuard)
  @Get('summary')
  summary(@Query() query: InventorySummaryQueryDto) {
    return this.inventoryService.summary(query);
  }
}
