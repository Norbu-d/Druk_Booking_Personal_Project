-- AlterEnum: venues take seats out of sale (broken seat, house seats).
ALTER TYPE "SeatStatus" ADD VALUE 'BLOCKED';
