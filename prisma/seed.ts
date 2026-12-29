import "dotenv/config";
import type { Prisma } from "../src/generated/prisma/client";
import { db } from "../src/server/db";

/** Starting catalogue. Prices are placeholders in minor units: set your own in the dashboard. */
const services: Prisma.ServiceCreateInput[] = [
  {
    slug: "views-promotion", category: "VIEWS", sortOrder: 1,
    nameAr: "ترويج مشاهدات الفيديو", nameEn: "Video view promotion",
    descriptionAr: "حملة إعلانية رسمية بهدف مشاهدات الفيديو، على منشورك نفسه.", descriptionEn: "An official ad campaign with a video views goal, run on your own post.",
    unitAr: "حملة", unitEn: "campaign", unitCost: 2000, unitPrice: 5000, minQuantity: 1, maxQuantity: 10,
    usesBudget: true, minBudget: 20000, maxBudget: 5000000, budgetFeeBps: 1500, requiresPost: true, requiresAdCode: true, provider: "tiktok_ads",
  },
  {
    slug: "reach-campaign", category: "REACH", sortOrder: 2,
    nameAr: "حملة زيادة الوصول", nameEn: "Reach campaign",
    descriptionAr: "إعلان يظهر لأكبر عدد من الأشخاص في المدينة والفئة التي تختارها.", descriptionEn: "An ad shown to as many people as possible in the city and audience you choose.",
    unitAr: "حملة", unitEn: "campaign", unitCost: 2000, unitPrice: 7500, minQuantity: 1, maxQuantity: 10,
    usesBudget: true, minBudget: 30000, maxBudget: 5000000, budgetFeeBps: 1500, requiresPost: true, requiresAdCode: true, provider: "tiktok_ads",
  },
  {
    slug: "account-report", category: "ANALYTICS", sortOrder: 3,
    nameAr: "تقرير تحليل الحساب", nameEn: "Account analysis report",
    descriptionAr: "مراجعة للمحتوى والتفاعل ومواعيد النشر، مع توصيات عملية.", descriptionEn: "A review of content, engagement and posting times, with practical advice.",
    unitAr: "تقرير", unitEn: "report", unitCost: 8000, unitPrice: 19900, minQuantity: 1, maxQuantity: 12, requiresPost: false, provider: "manual",
  },
  {
    slug: "content-plan", category: "CONTENT", sortOrder: 4,
    nameAr: "خطة محتوى وترويج", nameEn: "Content and promotion plan",
    descriptionAr: "أفكار فيديو ونصوص وجدول نشر لشهر، مناسبة لنشاطك.", descriptionEn: "A month of video ideas, scripts and a posting schedule for your business.",
    unitAr: "شهر", unitEn: "month", unitCost: 30000, unitPrice: 59900, minQuantity: 1, maxQuantity: 12, requiresPost: false, provider: "manual",
  },
  {
    slug: "ads-management", category: "ADS", sortOrder: 5,
    nameAr: "إدارة الحملات الإعلانية", nameEn: "Ad campaign management",
    descriptionAr: "إعداد حملاتك ومتابعتها وتحسينها أسبوعياً، مع ميزانية تحددها أنت.", descriptionEn: "Set-up, monitoring and weekly tuning of your campaigns, on a budget you set.",
    unitAr: "أسبوع", unitEn: "week", unitCost: 20000, unitPrice: 39900, minQuantity: 1, maxQuantity: 52,
    usesBudget: true, minBudget: 50000, maxBudget: 20000000, budgetFeeBps: 1000, requiresPost: false, provider: "tiktok_ads",
  },
  {
    slug: "influencer-campaign", category: "INFLUENCER", sortOrder: 6,
    nameAr: "حملة مع المؤثرين", nameEn: "Influencer campaign",
    descriptionAr: "ترشيح مؤثرين مناسبين والتنسيق معهم. أجر المؤثر من الميزانية التي تحددها.", descriptionEn: "We shortlist suitable creators and coordinate with them. Their fee comes from the budget you set.",
    unitAr: "مؤثر", unitEn: "creator", unitCost: 15000, unitPrice: 34900, minQuantity: 1, maxQuantity: 20,
    usesBudget: true, minBudget: 100000, maxBudget: 20000000, budgetFeeBps: 1000, requiresPost: false, provider: "manual",
  },
];

async function main() {
  // Only fills an empty catalogue, so it can never undo edits made in the dashboard.
  if ((await db.service.count()) > 0) return console.log("Services already exist; nothing changed.");
  await db.service.createMany({ data: services });
  console.log(`Added ${services.length} services.`);
}

main().finally(() => db.$disconnect());
