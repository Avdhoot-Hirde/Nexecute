package com.Nexecute.NexecuteServer.DTO;

import java.util.UUID;
import java.time.Instant;

public record UserResponseDto(
        UUID id,
        String userName,
        String email,
        String gitHubId,
        String gitHubUsername,
        String gitHubAvatarUrl,
        String avatarUrl,
        String displayName,
        String bio,
        String location,
        String website,
        Instant createdAt
) {}
