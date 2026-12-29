package com.Nexecute.NexecuteServer.Controller;

import com.Nexecute.NexecuteServer.Filter.CurrentUser;
import com.Nexecute.NexecuteServer.Service.GeminiAssistantService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/assistant")
public class AssistantController {
    private final CurrentUser currentUser;
    private final GeminiAssistantService assistant;

    @PostMapping("/analyze")
    public ResponseEntity<Map<String, String>> analyze(@RequestBody GeminiAssistantService.AnalysisRequest request) {
        String username = currentUser.require().getUser().getUserName();
        return ResponseEntity.ok(Map.of("analysis", assistant.analyze(username, request)));
    }
}
