import { Body, Controller, Get, Patch, Query } from '@nestjs/common';
import type { Notification, NotificationPreference, Page } from '@druk/shared';
import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ListNotificationsQueryDto, MarkNotificationsReadDto, UpdateNotificationPreferencesDto } from './notifications.dto';
import { NotificationsService } from './notifications.service';

/** The signed-in user's inbox and preferences. userId only from the JWT. */
@Controller('users/me')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get('notifications')
  list(@CurrentUser() auth: AuthUser, @Query() query: ListNotificationsQueryDto): Promise<Page<Notification>> {
    return this.notifications.list(auth.userId, query);
  }

  @Get('notifications/unread-count')
  async unreadCount(@CurrentUser() auth: AuthUser): Promise<{ unread: number }> {
    return { unread: await this.notifications.unreadCount(auth.userId) };
  }

  @Patch('notifications/read')
  async markRead(@CurrentUser() auth: AuthUser, @Body() body: MarkNotificationsReadDto): Promise<{ updated: number }> {
    return { updated: await this.notifications.markRead(auth.userId, body) };
  }

  @Get('notification-preferences')
  preferences(@CurrentUser() auth: AuthUser): Promise<NotificationPreference[]> {
    return this.notifications.getPreferences(auth.userId);
  }

  @Patch('notification-preferences')
  updatePreferences(@CurrentUser() auth: AuthUser, @Body() body: UpdateNotificationPreferencesDto): Promise<NotificationPreference[]> {
    return this.notifications.updatePreferences(auth.userId, body);
  }
}
