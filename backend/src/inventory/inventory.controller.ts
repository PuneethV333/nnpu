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
  UpdateInventoryCategoryDto,
  UpdateInventoryItemDto,
  UpdateInventoryLocationDto,
  WriteOffFromLocationDto,
  WriteOffInventoryDto,
} from './dto';
import { InventoryGuard } from './inventory.guard';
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

  // ───────────────────────────── lookups ─────────────────────────────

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
