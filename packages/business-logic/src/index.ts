export {
  generateTableQrToken,
  hashQrToken,
  verifyTableQrToken,
  renderTableQrSvg,
  type SignedQrPayload,
  type GeneratedQrToken,
} from './qr-crypto';

export {
  onboardRestaurantTenant,
  createRestaurantBranch,
  assignStaffMember,
  type BootstrapTenantResult,
} from './tenant-service';

export {
  createTableWithInitialQr,
  rotateTableQrCode,
  listBranchTablesWithQr,
  type TableWithQrView,
} from './floor-plan-service';

export {
  createMenuCategory,
  createMenuItemWithOptions,
  toggleMenuItemAvailability,
  getTenantMenuCatalog,
  type MenuCatalogItem,
} from './menu-service';

export {
  calculateLoyaltyPointsEarned,
  calculateLoyaltyPointsReversal,
  computeLoyaltyTier,
  classifyCustomerSegment,
  calculateNetSalaryPaise,
  scheduleStaffShift,
  recordStaffAttendance,
  generateStaffSalaryRecord,
  createOrUpdateCustomer,
  createLoyaltyReward,
  createPromoCoupon,
  type LoyaltyTier,
  type CustomerSegment,
} from './staff-crm-loyalty';

export {
  calculateBranchProfitAndLossPaise,
  summarizeDeliveryOperations,
  assignDeliveryRider,
  advanceDeliveryDispatch,
  recordBranchExpense,
  updateTenantStatusAsSuperAdmin,
  type BranchProfitAndLossSummary,
  type DeliveryReportMetrics,
} from './delivery-analytics';

export {
  forecastBranchSalesAndDemand,
  predictPeakDiningWindow,
  analyzeMenuEngineering,
  computeReplenishmentSuggestions,
  generateBranchAdvisoryAiReport,
  type HistoricalDailyPoint,
  type ForecastDayProjection,
  type PeakHourPrediction,
  type MenuQuadrant,
  type MenuEngineeringItem,
  type ReplenishmentRecommendation,
  type WasteAnalysisItem,
} from './ai-intelligence';