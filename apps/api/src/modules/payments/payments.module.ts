import { type DynamicModule, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.schema';
import { BookingsModule } from '../bookings/bookings.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PaymentReconcileProcessor, PaymentReconcileScheduler } from './payment-reconcile.processor';
import { CancellationsController } from './cancellations.controller';
import { CancellationsService } from './cancellations.service';
import { AdminLedgerController, VenueLedgerController } from './ledger.controller';
import { LedgerService } from './ledger.service';
import { AdminSubscriptionsController, VenueSubscriptionController } from './subscriptions.controller';
import { SubscriptionsService } from './subscriptions.service';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { MockPaymentProvider } from './providers/mock.provider';
import { PAYMENT_PROVIDERS, type PaymentProvider } from './providers/payment-provider';

/** Payments and providers. Enabled providers come from config: the mock only with MOCK_PAYMENTS=true. */
@Module({})
export class PaymentsModule {
  static register(): DynamicModule {
    const withQueue = process.env.NODE_ENV !== 'test';
    return {
      module: PaymentsModule,
      imports: [BookingsModule.register(), NotificationsModule],
      controllers: [PaymentsController, CancellationsController, AdminLedgerController, VenueLedgerController, AdminSubscriptionsController, VenueSubscriptionController],
      providers: [
        PaymentsService,
        CancellationsService,
        LedgerService,
        SubscriptionsService,
        MockPaymentProvider,
        PaymentReconcileScheduler,
        ...(withQueue ? [PaymentReconcileProcessor] : []),
        {
          provide: PAYMENT_PROVIDERS,
          inject: [ConfigService, MockPaymentProvider],
          useFactory: (config: ConfigService<Env, true>, mock: MockPaymentProvider): PaymentProvider[] =>
            config.get('MOCK_PAYMENTS', { infer: true }) ? [mock] : [],
        },
      ],
    };
  }
}
