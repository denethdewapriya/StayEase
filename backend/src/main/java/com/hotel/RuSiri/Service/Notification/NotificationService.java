package com.hotel.RuSiri.Service.Notification;

import com.hotel.RuSiri.DTO.Notification.NotificationResponseDTO;
import com.hotel.RuSiri.Entity.Notification.Notification;
import com.hotel.RuSiri.Entity.Notification.NotificationType;
import com.hotel.RuSiri.Entity.User.User;
import com.hotel.RuSiri.Exception.ForbiddenException;
import com.hotel.RuSiri.Exception.NotFoundException;
import com.hotel.RuSiri.Repository.Notification.NotificationRepository;
import com.hotel.RuSiri.Security.AuthHelper;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class NotificationService {

    private final NotificationRepository notificationRepository;
    private final AuthHelper authHelper;

    public NotificationService(NotificationRepository notificationRepository,
                               AuthHelper authHelper) {
        this.notificationRepository = notificationRepository;
        this.authHelper = authHelper;
    }

    // create notification (reusable)
    public void createNotification(User user, String message, NotificationType type) {
        Notification notification = Notification.builder()
                .user(user)
                .message(message)
                .type(type)
                .isRead(false)
                .build();

        notificationRepository.save(notification);
    }

    // get logged user's notifications
    public List<NotificationResponseDTO> getMyNotifications() {
        return notificationRepository.findAllByUserOrderByCreatedAtDesc(authHelper.currentUser())
                .stream()
                .map(this::mapToDTO)
                .toList();
    }

    // FIX: only the owner can touch a notification
    private Notification findOwned(Long id) {
        Notification notification = notificationRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Notification not found"));

        if (!notification.getUser().getId().equals(authHelper.currentUser().getId())) {
            throw new ForbiddenException("This notification is not yours");
        }
        return notification;
    }

    // mark one as read
    public void markAsRead(Long id) {
        Notification notification = findOwned(id);
        notification.setRead(true);
        notificationRepository.save(notification);
    }

    // mark all as read
    public void markAllAsRead() {
        List<Notification> unread = notificationRepository.findAllByUserAndIsReadFalse(authHelper.currentUser());
        unread.forEach(n -> n.setRead(true));
        notificationRepository.saveAll(unread);
    }

    // unread count (for bell badge)
    public long getUnreadCount() {
        return notificationRepository.countByUserAndIsReadFalse(authHelper.currentUser());
    }

    // delete notification
    public void deleteNotification(Long id) {
        notificationRepository.delete(findOwned(id));
    }

    private NotificationResponseDTO mapToDTO(Notification n) {
        return NotificationResponseDTO.builder()
                .id(n.getId())
                .message(n.getMessage())
                .type(n.getType())
                .isRead(n.isRead())
                .createdAt(n.getCreatedAt())
                .build();
    }
}
