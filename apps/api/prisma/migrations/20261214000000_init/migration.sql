-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "NutritionalGoal" AS ENUM ('BALANCED', 'WEIGHT_LOSS', 'MUSCLE_GAIN', 'LOW_ULTRAPROCESSED', 'FAMILY_ECONOMY');

-- CreateEnum
CREATE TYPE "ReceiptStatus" AS ENUM ('QUEUED', 'PROCESSING', 'COOLDOWN_RETRY', 'COMPLETED', 'FAILED', 'MANUAL_REVIEW');

-- CreateEnum
CREATE TYPE "ProcessedVia" AS ENUM ('FAST_PATH_3S', 'QUEUE_WORKER_10S', 'PENDING');

-- CreateEnum
CREATE TYPE "ItemCategory" AS ENUM ('HORTIFRUTI', 'PROTEINAS', 'LATICINIOS', 'GRAOS_CEREAIS', 'PADARIA_MASSAS', 'BEBIDAS', 'ULTRAPROCESSADOS_DOCES', 'MERCEARIA_TEMPEROS', 'LIMPEZA_CASA', 'HIGIENE_PESSOAL', 'OUTROS');

-- CreateEnum
CREATE TYPE "NovaGroup" AS ENUM ('IN_NATURA', 'MINIMAMENTE_PROCESSADO', 'INGREDIENTE_CULINARIO', 'PROCESSADO', 'ULTRAPROCESSADO', 'NAO_ALIMENTAR');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "monthlyBudgetCents" INTEGER NOT NULL DEFAULT 150000,
    "nutritionalGoal" "NutritionalGoal" NOT NULL DEFAULT 'BALANCED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RefreshToken" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "userAgent" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RefreshToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Receipt" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "qrCodeUrl" TEXT NOT NULL,
    "accessKey" TEXT,
    "uf" TEXT DEFAULT 'RJ',
    "status" "ReceiptStatus" NOT NULL DEFAULT 'QUEUED',
    "cooldownFlag" BOOLEAN NOT NULL DEFAULT false,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextRetryAt" TIMESTAMP(3),
    "lastError" TEXT,
    "storeName" TEXT,
    "storeCnpj" TEXT,
    "storeAddress" TEXT,
    "issuedAt" TIMESTAMP(3),
    "totalAmountCents" INTEGER,
    "discountAmountCents" INTEGER DEFAULT 0,
    "paymentMethod" TEXT,
    "processedVia" "ProcessedVia" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Receipt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReceiptItem" (
    "id" TEXT NOT NULL,
    "receiptId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT,
    "quantity" DOUBLE PRECISION NOT NULL,
    "unit" TEXT NOT NULL DEFAULT 'UN',
    "unitPriceCents" INTEGER NOT NULL,
    "totalPriceCents" INTEGER NOT NULL,
    "category" "ItemCategory" NOT NULL DEFAULT 'OUTROS',
    "novaGroup" "NovaGroup" NOT NULL DEFAULT 'MINIMAMENTE_PROCESSADO',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReceiptItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReceiptFeedback" (
    "id" TEXT NOT NULL,
    "receiptId" TEXT NOT NULL,
    "modelUsed" TEXT NOT NULL,
    "nutritionalScore" INTEGER NOT NULL,
    "financialScore" INTEGER NOT NULL,
    "summary" TEXT NOT NULL,
    "nutritionalHighlights" JSONB NOT NULL,
    "financialHighlights" JSONB NOT NULL,
    "smartSwaps" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReceiptFeedback_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "RefreshToken_userId_idx" ON "RefreshToken"("userId");

-- CreateIndex
CREATE INDEX "RefreshToken_expiresAt_idx" ON "RefreshToken"("expiresAt");

-- CreateIndex
CREATE INDEX "Receipt_userId_createdAt_idx" ON "Receipt"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "Receipt_userId_issuedAt_idx" ON "Receipt"("userId", "issuedAt");

-- CreateIndex
CREATE INDEX "Receipt_userId_status_idx" ON "Receipt"("userId", "status");

-- CreateIndex
CREATE INDEX "Receipt_status_nextRetryAt_idx" ON "Receipt"("status", "nextRetryAt");

-- CreateIndex
CREATE UNIQUE INDEX "Receipt_userId_accessKey_key" ON "Receipt"("userId", "accessKey");

-- CreateIndex
CREATE INDEX "ReceiptItem_receiptId_idx" ON "ReceiptItem"("receiptId");

-- CreateIndex
CREATE INDEX "ReceiptItem_category_idx" ON "ReceiptItem"("category");

-- CreateIndex
CREATE UNIQUE INDEX "ReceiptFeedback_receiptId_key" ON "ReceiptFeedback"("receiptId");

-- AddForeignKey
ALTER TABLE "RefreshToken" ADD CONSTRAINT "RefreshToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Receipt" ADD CONSTRAINT "Receipt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReceiptItem" ADD CONSTRAINT "ReceiptItem_receiptId_fkey" FOREIGN KEY ("receiptId") REFERENCES "Receipt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReceiptFeedback" ADD CONSTRAINT "ReceiptFeedback_receiptId_fkey" FOREIGN KEY ("receiptId") REFERENCES "Receipt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

