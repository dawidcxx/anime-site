import "@/global.css";
import { uuidFromString } from "@anime-site/common";
import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { Route, Router, Switch, useLocation } from "wouter";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Inputs";
import { useLoading } from "@/hooks/useLoading";
import { todosApi } from "@/lib/apis";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Router>
      <AppRouter />
    </Router>
  </StrictMode>,
);
// small change to trigger it
function AppRouter() {
  return (
    <Switch>
      <Route path="/:id">
        {(params: { id: string }) => <App selectedTodoId={params.id} />}
      </Route>
      <Route path="/">
        <App selectedTodoId={null} />
      </Route>
      <Route>
        <App selectedTodoId={null} />
      </Route>
    </Switch>
  );
}

function App({ selectedTodoId }: { selectedTodoId: string | null }) {
  const {
    data,
    error: fetchError,
    isLoading,
    reload,
  } = useLoading("todos", () => todosApi.list());
  const [title, setTitle] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [, navigate] = useLocation();

  const todos = data?.todos ?? [];
  const error =
    actionError ??
    (fetchError
      ? fetchError instanceof Error
        ? fetchError.message
        : "Failed to load todos"
      : null);

  const onCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!title.trim()) {
      return;
    }

    try {
      setActionError(null);
      await todosApi.create({ body: { content: title } });
      setTitle("");
      await reload();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to create todo",
      );
    }
  };

  const onToggle = async (id: string) => {
    try {
      setActionError(null);
      await todosApi.toggle({ params: { id: uuidFromString(id) } });
      await reload();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to toggle todo",
      );
    }
  };

  const onSelect = (id: string) => {
    const nextPath = selectedTodoId === id ? "/" : `/${id}`;
    navigate(nextPath);
  };

  const selectedTodo =
    selectedTodoId === null
      ? null
      : (todos.find((todo) => todo.id === selectedTodoId) ?? null);

  return (
    <div className="mx-auto min-h-screen w-full max-w-2xl p-6">
      <h1 className="mb-6 text-3xl font-bold">Todo Demo</h1>

      <form className="mb-6 flex gap-2" onSubmit={onCreate}>
        <Input
          aria-label="Todo title"
          placeholder="What needs to be done?"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
        <Button type="submit">Add</Button>
      </form>

      {error && (
        <Alert variant="danger" className="mb-4" role="alert">
          {error}
        </Alert>
      )}

      {selectedTodo && (
        <Alert className="mb-4">Selected todo: {selectedTodo.content}</Alert>
      )}

      {selectedTodoId && !selectedTodo && (
        <Alert variant="warning" className="mb-4">
          Selected todo does not exist.
        </Alert>
      )}

      {isLoading ? (
        <p>Loading...</p>
      ) : (
        <ul className="space-y-2">
          {todos.map((todo) => (
            <li
              key={todo.id}
              className={`flex items-center justify-between gap-4 rounded-lg border p-3 ${
                selectedTodoId === todo.id
                  ? "border-primary/50 bg-raised"
                  : "border-line bg-surface"
              }`}
            >
              <button
                className="min-w-0 cursor-pointer text-left"
                onClick={() => onSelect(todo.id)}
                type="button"
              >
                <p
                  className={
                    todo.completed
                      ? "break-words text-muted line-through"
                      : "break-words text-foreground"
                  }
                >
                  {todo.content}
                </p>
                <p className="text-xs text-muted">
                  {new Date(todo.createdAt).toLocaleString()}
                </p>
              </button>
              <Button
                size="sm"
                variant="outline"
                className="shrink-0"
                onClick={() => onToggle(todo.id)}
              >
                {todo.completed ? "Undo" : "Done"}
              </Button>
            </li>
          ))}
          {todos.length === 0 && (
            <li className="text-sm text-muted">No todos yet.</li>
          )}
        </ul>
      )}
    </div>
  );
}