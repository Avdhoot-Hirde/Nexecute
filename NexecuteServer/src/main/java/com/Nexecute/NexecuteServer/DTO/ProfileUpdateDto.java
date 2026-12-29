package com.Nexecute.NexecuteServer.DTO;

public record ProfileUpdateDto(
        String displayName,
        String bio,
        String location,
        String website,
        String avatarUrl
) {}
