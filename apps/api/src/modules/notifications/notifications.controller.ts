import { Body, Controller, Get, HttpStatus, Patch, Query } from '@nestjs/common';
import { ZodResponse } from 'nestjs-zod';
import type { Notification, NotificationPreference, Page } from '@druk/shared';
import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { MarkNotificationsReadResponseDto, NotificationPageDto, NotificationPreferenceDto, UnreadCountDto } from '../../common/dto/responses';
import { ListNotificationsQueryDto, MarkNotificationsReadDto, UpdateNotificationPreferencesDto } from './notifications.dto';
import { NotificationsService } from './notifications.service';

/** The signed-in user's inbox and preferences. userId only from the JWT. */
@Controller('users/me')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get('notifications')
  @ZodResponse({ status: HttpStatus.OK, type: NotificationPageDto })
  list(@CurrentUser() auth: AuthUser, @Query() query: ListNotificationsQueryDto): Promise<Page<Notification>> {
    return this.notifications.list(auth.userId, query);
  }

  @Get('notifications/unread-count')
  @ZodResponse({ status: HttpStatus.OK, type: UnreadCountDto })
  async unreadCount(@CurrentUser() auth: AuthUser): Promise<{ unread: number }> {
    return { unread: await this.notifications.unreadCount(auth.userId) };
  }

  @Patch('notifications/read')
  @ZodResponse({ status: HttpStatus.OK, type: MarkNotificationsReadResponseDto })
  async markRead(@CurrentUser() auth: AuthUser, @Body() body: MarkNotificationsReadDto): Promise<{ updated: number }> {
    return { updated: await this.notifications.markRead(auth.userId, body) };
  }

  @Get('notification-preferences')
  @ZodResponse({ status: HttpStatus.OK, type: [NotificationPreferenceDto] })
  preferences(@CurrentUser() auth: AuthUser): Promise<NotificationPreference[]> {
    return this.notifications.getPreferences(auth.userId);
  }

  @Patch('notification-preferences')
  @ZodResponse({ status: HttpStatus.OK, type: [NotificationPreferenceDto] })
  updatePreferences(@CurrentUser() auth: AuthUser, @Body() body: UpdateNotificationPreferencesDto): Promise<NotificationPreference[]> {
    return this.notifications.updatePreferences(auth.userId, body);
  }
}
