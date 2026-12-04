"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useDispatch } from "react-redux";

import Button from "../../ui/Button";
import { updateName } from "./userSlice";

function CreateUser() {
  const [username, setUsername] = useState("");
  const [isPending, startTransition] = useTransition();

  const dispatch = useDispatch();
  const router = useRouter();

  function handleSubmit(e) {
    e.preventDefault();

    const name = username.trim();
    if (!name || isPending) return;

    startTransition(() => {
      dispatch(updateName(name));
      router.push("/menu");
    });
  }

  return (
    <form onSubmit={handleSubmit}>
      <p className="mb-4 text-sm text-stone-600 md:text-base">
        👋 Welcome! Please start by telling us your name:
      </p>

      <input
        type="text"
        placeholder="Your full name"
        value={username}
        onChange={(e) => setUsername(e.target.value)}
        onFocus={() => router.prefetch("/menu")}
        autoComplete="name"
        disabled={isPending}
        className="input mb-8 w-72"
        required
      />

      {username.trim() !== "" && (
        <div>
          <Button type="primary" htmlType="submit" disabled={isPending}>
            <span aria-live="polite">{isPending ? "Opening menu…" : "Start ordering"}</span>
          </Button>
        </div>
      )}
    </form>
  );
}

export default CreateUser;
