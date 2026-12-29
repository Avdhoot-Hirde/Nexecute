import { create } from "zustand";
import { persist } from "zustand/middleware";
import { authFetch, useAuthStore } from "./AuthStore";

const EXECUTE_PATH =
  import.meta.env.VITE_IDE_EXECUTE_PATH ||
  import.meta.env.VITE_EXECUTE_PATH ||
  "/api/trial/execute";
const HISTORY_PATH = import.meta.env.VITE_IDE_HISTORY_PATH || "/api/history";
const ASSISTANT_ANALYZE_PATH =
  import.meta.env.VITE_ASSISTANT_ANALYZE_PATH || "/api/assistant/analyze";
const GITHUB_PUSH_PATH =
  import.meta.env.VITE_GITHUB_PUSH_PATH || "/api/github/push";
const WEBSOCKET_URL = import.meta.env.VITE_IDE_WEBSOCKET_URL;

const classNameFromFile = (file) =>
  (file || "Solution.java")
    .replace(/\.java$/i, "")
    .replace(/[^A-Za-z0-9_$]/g, "_")
    .replace(/^(\d)/, "_$1") || "Solution";

const javaSnippet = (file = "Solution.java") => `public class ${classNameFromFile(file)} {
  public static void main(String[] args) {
    System.out.println("Hello World!!");
  }
}`;
export const IDE_LANGUAGES = [
  {
    value: "python",
    label: "Python",
    file: "Solution.py",
    snippet: 'print("Hello World!!")',
  },
  {
    value: "java",
    label: "Java",
    file: "Solution.java",
    snippet: javaSnippet("Solution.java"),
  },
  {
    value: "cpp",
    label: "C++",
    file: "Solution.cpp",
    snippet: `#include <iostream>

int main() {
  std::cout << "Hello World!!" << std::endl;
  return 0;
}`,
  },
  {
    value: "javascript",
    label: "JavaScript",
    file: "Solution.js",
    snippet: "console.log('Hello World!!');",
  },
  {
    value: "c", label: "C", file: "Solution.c",
    snippet: '#include <stdio.h>\n\nint main(void) {\n  printf("Hello World!!\\n");\n  return 0;\n}',
  },
  {
    value: "go", label: "Go", file: "Solution.go",
    snippet: 'package main\n\nimport "fmt"\n\nfunc main() {\n  fmt.Println("Hello World!!")\n}',
  },
  {
    value: "rust", label: "Rust", file: "Solution.rs",
    snippet: 'fn main() {\n  println!("Hello World!!");\n}',
  },
  {
    value: "ruby", label: "Ruby", file: "Solution.rb",
    snippet: 'puts "Hello World!!"',
  },
  {
    value: "php", label: "PHP", file: "Solution.php",
    snippet: '<?php\necho "Hello World!!\\n";',
  },
  {
    value: "typescript", label: "TypeScript", file: "Solution.ts",
    snippet: 'const greeting: string = "Hello World!!";\nconsole.log(greeting);',
  },
];

const initialLanguage = IDE_LANGUAGES.find((language) => language.value === "python");
let ideSocket = null;
let historyRequest = 0;
let activeExecution = null;
const historyIdentity = state => state.user?.id || state.user?.sub || state.user?.userName || state.isAuthenticated;

function normalizeHistory(payload) {
  const items = payload?.history || payload?.data || payload;
  if (!Array.isArray(items)) return [];
  return items.map((item, index) => ({
    id: item.id || `${item.createdAt || "run"}-${index}`,
    language: item.language || "python",
    code: item.code || "",
    fileName: item.fileName || item.file,
    status: item.status || "done",
    createdAt: item.createdAt || item.timestamp || item.lastEdit,
  }));
}

async function responseData(response) {
  return response.json().catch(() => ({}));
}

async function askAssistant(request) {
  const response = await authFetch(ASSISTANT_ANALYZE_PATH, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });
  const data = await responseData(response);
  if (!response.ok) throw new Error(data.message || data.error || "AI analysis failed.");
  return data.analysis;
}

export const useIdeStore = create(
  persist(
    (set, get) => ({
      language: initialLanguage.value,
      file: initialLanguage.file,
      code: initialLanguage.snippet,
      stdin: "",
      consoleEntry: "",
      consoleLines: [
        {
          type: "muted",
          text: "Nexecute terminal ready. Run your code to begin.\n",
        },
      ],
      status: "idle",
      history: [],
      historyLoading: true,
      historyError: null,
      deletingHistoryIds: [],
      socketState: WEBSOCKET_URL ? "connecting" : "http",
      awaitingInput: false,
      executionMode: null,
      assistantMessages: [
        {
          id: "welcome",
          role: "assistant",
          text: "Run or analyze your code and I'll surface suggestions here.",
        },
      ],
      assistantLoading: false,
      assistantStreamId: null,
      githubRepository: "",
      githubBranch: "main",
      githubPath: initialLanguage.file,
      commitMessage: "Add solution from Nexecute",
      pushStatus: "idle",
      pushError: null,
      pushedUrl: null,

      setCode: (code) => set({ code }),
      setFile: (file) => set((state) => {
  let code = state.code;
  if (state.language === "java") {
    const newName = classNameFromFile(file);
    // Rewrite the first top-level class declaration
    code = code.replace(
      /(\bpublic\s+class\s+|\bclass\s+)([A-Za-z_$][\w$]*)/,
      (_, prefix) => `${prefix}${newName}`,
    );
  }
  return {
    file,
    code,
    githubPath: state.githubPath === state.file ? file : state.githubPath,
    pushError: null,
    pushedUrl: null,
  };
}),
      setConsoleEntry: (consoleEntry) => set({ consoleEntry }),
      setStdin: (stdin) => set({ stdin }),
      setConsoleLines: (consoleLines) => set({ consoleLines }),
      setGithubRepository: (githubRepository) =>
        set({ githubRepository, pushError: null, pushedUrl: null }),
      setGithubBranch: (githubBranch) =>
        set({ githubBranch, pushError: null, pushedUrl: null }),
      setGithubPath: (githubPath) =>
        set({ githubPath, pushError: null, pushedUrl: null }),
      setCommitMessage: (commitMessage) =>
        set({ commitMessage, pushError: null, pushedUrl: null }),

      appendConsole: (text, type = "output") => {
        if (text === undefined || text === null || text === "") return;
        // Output arrives in arbitrary chunks, not necessarily complete lines.
        set((state) => ({
          consoleLines: [...state.consoleLines, { type, text: String(text) }],
        }));
      },

      addHistoryItem: (entry) => {
        if (!entry?.id) return;
        historyRequest += 1;
        const normalized = normalizeHistory([entry])[0];
        set((state) => ({
          history: [normalized, ...state.history.filter(item => item.id !== entry.id)],
          historyLoading: false,
          historyError: null,
        }));
      },

      loadHistory: async () => {
        const request = ++historyRequest;
        set({ historyLoading: true, historyError: null });
        try {
          const response = await authFetch(HISTORY_PATH);
          if (!response.ok) throw new Error("History is unavailable");
          const entries = normalizeHistory(await responseData(response));
          if (request === historyRequest) set({ history: entries });
        } catch (error) {
          if (request === historyRequest) set({ history: [], historyError: error.message });
        } finally {
          if (request === historyRequest) set({ historyLoading: false });
        }
      },

      deleteHistoryItem: async (id) => {
        if (get().deletingHistoryIds.includes(id)) return;
        set((state) => ({
          deletingHistoryIds: [...state.deletingHistoryIds, id],
          historyError: null,
        }));
        try {
          const response = await authFetch(`${HISTORY_PATH.replace(/\/$/, "")}/${encodeURIComponent(id)}`, {
            method: "DELETE",
          });
          if (!response.ok) {
            const data = await responseData(response);
            throw new Error(data.message || data.error || "Could not delete this saved run.");
          }
          set((state) => ({
            history: state.history.filter((item) => item.id !== id),
          }));
        } catch (error) {
          set({ historyError: error.message || "Could not delete this saved run." });
        } finally {
          set((state) => ({
            deletingHistoryIds: state.deletingHistoryIds.filter((itemId) => itemId !== id),
          }));
        }
      },

      connectSocket: () => {
        if (!WEBSOCKET_URL || ideSocket) return;
        const socketUrl = new URL(WEBSOCKET_URL, window.location.href);
        const token = useAuthStore.getState().accessToken;
        if (token) socketUrl.searchParams.set("token", token);
        const socket = new WebSocket(socketUrl);
        ideSocket = socket;
        set({ socketState: "connecting" });

        socket.addEventListener("open", () => {
          if (ideSocket === socket) set({ socketState: "connected" });
        });
        const connectionLost = () => {
          if (ideSocket !== socket) return;
          if (get().assistantLoading) {
            set((state) => ({
              assistantLoading: false,
              assistantStreamId: null,
              assistantMessages: [...state.assistantMessages, {
                id: `${Date.now()}-assistant-disconnected`,
                role: "assistant",
                text: "The live assistant connection closed before the response arrived. Please try again.",
              }],
            }));
          }
          if (get().status === "running" && get().executionMode === "socket") {
            get().appendConsole("\nConnection lost. Run the program again.\n", "error");
            set({ status: "error" });
          }
          set({ socketState: "disconnected", awaitingInput: false });
        };
        socket.addEventListener("close", () => {
          if (ideSocket === socket) {
            connectionLost();
            ideSocket = null;
          }
        });
        socket.addEventListener("error", connectionLost);
        socket.addEventListener("message", (event) => {
          if (ideSocket !== socket) return;
          let message;
          try {
            message = JSON.parse(event.data);
          } catch {
            message = { type: "stdout", data: event.data };
          }

          if (!message || typeof message !== "object") return;
          const text = message.data ?? message.output ?? message.message ?? "";
          if (message.type === "history") {
            get().addHistoryItem(message.entry);
          } else if (message.type === "history_error") {
            set({ historyError: text });
          } else if (["stdout", "output"].includes(message.type)) {
            get().appendConsole(text);
          } else if (message.type === "stderr") {
            get().appendConsole(text, "error");
          } else if (message.type === "input") {
            if (get().status !== "running" || get().executionMode !== "socket") return;
            get().appendConsole(text, "prompt");
            set({ awaitingInput: true });
          } else if (message.type === "assistant_delta") {
            set((state) => {
              const id = state.assistantStreamId || `${Date.now()}-assistant-stream`;
              const exists = state.assistantMessages.some((item) => item.id === id);
              return {
                assistantLoading: true,
                assistantStreamId: id,
                assistantMessages: exists
                  ? state.assistantMessages.map((item) => item.id === id ? { ...item, text: item.text + text } : item)
                  : [...state.assistantMessages, { id, role: "assistant", text }],
              };
            });
          } else if (["assistant", "analysis"].includes(message.type)) {
            set((state) => {
              const streamId = state.assistantStreamId;
              return {
                assistantLoading: false,
                assistantStreamId: null,
                assistantMessages: streamId
                  ? state.assistantMessages.map((item) => item.id === streamId ? { ...item, text: text || item.text } : item)
                  : [...state.assistantMessages, { id: `${Date.now()}`, role: "assistant", text }],
              };
            });
          } else if (message.type === "assistant_error") {
            set((state) => ({
              assistantLoading: false,
              assistantStreamId: null,
              assistantMessages: [
                ...state.assistantMessages,
                { id: `${Date.now()}`, role: "assistant", text: text || "Could not get an AI response right now." },
              ],
            }));
          } else if (message.type === "status") {
            const nextStatus =
              message.status === "completed" ? "done" : message.status;
            if (message.status === "error" && get().executionMode === "socket"
                && activeExecution && typeof message.exitCode === "number") {
              const run = activeExecution;
              const stderr = get().consoleLines
                .filter((line) => line.type === "error")
                .map((line) => line.text)
                .join("")
                .slice(-8_000);
              activeExecution = null;
              askAssistant({
                mode: "EXPLAIN_ERROR",
                language: run.language,
                code: run.code,
                exitCode: message.exitCode,
                stderr,
                stdin: run.stdin,
              }).then((answer) => set((current) => ({
                assistantMessages: [...current.assistantMessages, { id: `${Date.now()}-socket-error`, role: "assistant", text: answer }],
              }))).catch((error) => set((current) => ({
                assistantMessages: [...current.assistantMessages, {
                  id: `${Date.now()}-socket-error`, role: "assistant",
                  text: error.message || "Could not get an AI explanation right now.",
                }],
              })));
            } else if (message.status === "completed") {
              activeExecution = null;
            }
            set({
              awaitingInput: nextStatus === "running" ? get().awaitingInput : false,
              status: ["idle", "running", "done", "error"].includes(
                nextStatus,
              )
                ? nextStatus
                : "idle",
            });
          }
        });
      },

      disconnectSocket: () => {
        if (!ideSocket) return;
        const socket = ideSocket;
        ideSocket = null;
        activeExecution = null;
        socket.close();
        set({
          socketState: "disconnected",
          awaitingInput: false,
          status: get().executionMode === "socket" && get().status === "running"
            ? "error" : get().status,
        });
      },

      initialize: () => {
        get().loadHistory();
        get().connectSocket();
      },

      changeLanguage: (nextLanguage) => {
        const state = get();
        const previous = IDE_LANGUAGES.find(
          (item) => item.value === state.language,
        );
        const next = IDE_LANGUAGES.find(
          (item) => item.value === nextLanguage,
        );
        if (!next) return;
        const shouldReplacePath =
          !state.githubPath || state.githubPath === previous?.file;
        set({
          language: next.value,
          file: next.file,
          code: next.snippet,
          githubPath: shouldReplacePath ? next.file : state.githubPath,
        });
      },

      runCode: async () => {
        const state = get();
        const historyOwner = historyIdentity(useAuthStore.getState());
        if (state.status === "running") return;
        if (state.socketState === "connecting") {
          get().appendConsole("Connecting to the live terminal. Wait for Live connection before running.\n", "muted");
          return;
        }
        set({
          status: "running",
          awaitingInput: false,
          consoleEntry: "",
          executionMode: ideSocket?.readyState === WebSocket.OPEN ? "socket" : "http",
          consoleLines: [
            { type: "command", text: `$ run ${state.language}\n` },
            { type: "muted", text: "Compiling and starting process...\n" },
          ],
        });
        activeExecution = {
          language: state.language,
          code: state.code,
          stdin: state.stdin,
        };

        if (ideSocket?.readyState === WebSocket.OPEN) {
          try {
            ideSocket.send(
              JSON.stringify({
                type: "execute",
                language: state.language,
                file: state.file,
                code: state.code,
                stdin: "",
              }),
            );
          } catch {
            get().appendConsole("Unable to start execution. Run the program again.\n", "error");
            set({ status: "error", awaitingInput: false });
          }
          return;
        }

        let executionResult = null;
        try {
          const response = await authFetch(EXECUTE_PATH, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              language: state.language,
              code: state.code,
              stdin: state.stdin,
              file: state.file,
            }),
          });
          const data = await responseData(response);
          executionResult = data;
          if (historyOwner === historyIdentity(useAuthStore.getState())) {
            if (data.history) get().addHistoryItem(data.history);
            if (data.historyError) set({ historyError: data.historyError });
          }
          if (!response.ok) {
            throw new Error(
              data.stderr || data.error || data.message || "Execution failed",
            );
          }
          get().appendConsole(
            data.stdout || data.output || "Process completed with no output.",
          );
          if (data.stderr) get().appendConsole(data.stderr, "error");
          activeExecution = null;
          set({ status: "done", awaitingInput: false });
        } catch (error) {
          get().appendConsole(error.message || "Execution failed", "error");
          set({ status: "error", awaitingInput: false });
          if (executionResult?.status === "error") {
            askAssistant({
              mode: "EXPLAIN_ERROR",
              language: state.language,
              code: state.code,
              exitCode: executionResult.exitCode,
              stderr: executionResult.stderr || "",
              stdin: state.stdin,
            }).then((text) => set((current) => ({
              assistantMessages: [...current.assistantMessages, { id: `${Date.now()}-error`, role: "assistant", text }],
            }))).catch((assistantError) => set((current) => ({
              assistantMessages: [...current.assistantMessages, {
                id: `${Date.now()}-error`, role: "assistant",
                text: assistantError.message || "Could not get an AI explanation right now.",
              }],
            })));
          }
          activeExecution = null;
        }
      },

      submitConsoleInput: () => {
        const { consoleEntry, status, executionMode } = get();
        if (status !== "running" || executionMode !== "socket" ||
            ideSocket?.readyState !== WebSocket.OPEN) return;
        try {
          // One message represents one submitted line, including an empty line.
          ideSocket.send(JSON.stringify({ type: "stdin", data: consoleEntry }));
          if (activeExecution) activeExecution.stdin += `${consoleEntry}\n`;
          get().appendConsole(`${consoleEntry}\n`, "command");
          set({ consoleEntry: "", awaitingInput: false });
        } catch {
          get().appendConsole("\nUnable to send input. Run the program again.\n", "error");
          set({ status: "error", awaitingInput: false });
        }
      },

      requestAnalysis: () => {
        const state = get();
        if (state.assistantLoading) return;
        const selectedLanguage = IDE_LANGUAGES.find(
          (item) => item.value === state.language,
        );
        set((current) => ({
          assistantLoading: true,
          assistantMessages: [
            ...current.assistantMessages,
            {
              id: `${Date.now()}-user`,
              role: "user",
              text: `Review my ${selectedLanguage?.label} code.`,
            },
          ],
        }));

        if (ideSocket?.readyState === WebSocket.OPEN) {
          try {
            ideSocket.send(JSON.stringify({
              type: "analyze",
              language: state.language,
              code: state.code,
            }));
          } catch (error) {
            set((current) => ({
              assistantLoading: false,
              assistantMessages: [...current.assistantMessages, {
                id: `${Date.now()}-review-error`,
                role: "assistant",
                text: error.message || "Could not send the analysis request.",
              }],
            }));
          }
        } else {
          set((current) => ({
            assistantLoading: false,
            assistantMessages: [...current.assistantMessages, {
              id: `${Date.now()}-offline`,
              role: "assistant",
              text: "AI analysis needs VITE_IDE_WEBSOCKET_URL and a connected backend.",
            }],
          }));
        }
      },

      loadHistoryItem: (item) => {
        if (item.code == null || get().status === "running") return false;
        const language = IDE_LANGUAGES.find(
          (entry) => entry.value === item.language,
        );
        set({
          language: item.language,
          file: item.fileName || item.file || language?.file || get().file,
          githubPath: item.fileName || item.file || language?.file || get().file,
          code: item.code,
          stdin: "",
          consoleEntry: "",
          status: "idle",
          awaitingInput: false,
          executionMode: null,
          consoleLines: [{ type: "muted", text: "Saved code loaded. Run it to execute again.\n" }],
        });
        return true;
      },

      applySuggestedCode: (code) => set({ code }),

      pushToGithub: async () => {
        const state = get();
        if (state.pushStatus === "pushing") return null;
        const repository = state.githubRepository.trim();
        const branch = state.githubBranch.trim() || "main";
        const path = state.githubPath.trim();
        const message = state.commitMessage.trim();

        if (!repository || !repository.includes("/")) {
          set({
            pushStatus: "error",
            pushError: "Enter a repository as owner/repository.",
          });
          return null;
        }
        if (!path) {
          set({ pushStatus: "error", pushError: "Enter a file path." });
          return null;
        }
        if (!message) {
          set({ pushStatus: "error", pushError: "Enter a commit message." });
          return null;
        }

        set({ pushStatus: "pushing", pushError: null, pushedUrl: null });
        try {
          const response = await authFetch(GITHUB_PUSH_PATH, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              repository,
              branch,
              path,
              message,
              content: state.code,
              language: state.language,
            }),
          });
          const data = await responseData(response);
          if (!response.ok) {
            throw new Error(
              data.message || data.error || "Unable to push code to GitHub.",
            );
          }
          const pushedUrl =
            data.htmlUrl || data.url || data.content?.html_url || null;
          set({ pushStatus: "success", pushError: null, pushedUrl });
          return data;
        } catch (error) {
          set({
            pushStatus: "error",
            pushError: error.message || "Unable to push code to GitHub.",
          });
          return null;
        }
      },
    }),
    {
      name: "nexecute-ide",
      partialize: ({
        language,
        file,
        code,
        stdin,
        githubRepository,
        githubBranch,
        githubPath,
        commitMessage,
      }) => ({
        language,
        file,
        code,
        stdin,
        githubRepository,
        githubBranch,
        githubPath,
        commitMessage,
      }),
    },
  ),
);

// History belongs to the authenticated account, never to browser persistence.
useAuthStore.subscribe?.((state, previous) => {
  if (state.isAuthenticated !== previous.isAuthenticated || historyIdentity(state) !== historyIdentity(previous)) {
    historyRequest += 1;
    const reconnect = Boolean(ideSocket) && state.isAuthenticated;
    useIdeStore.getState().disconnectSocket();
    useIdeStore.setState({ history: [], historyLoading: false, historyError: null });
    if (reconnect) useIdeStore.getState().connectSocket();
  }
});
