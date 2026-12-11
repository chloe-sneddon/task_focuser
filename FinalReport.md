# Final Report

## Project summary (1–3 sentences)
Task Focuser is a mobile-first task manager application with normal features like marking off to-do list items and creating reminders. Additional features make Task Focuser more effective for daily use by removing notification fatigue and increasing task completion dopamine. These features include marking a task as completed through an nfc tap, the ability to pause reminders, confetti and a satisfying champagne popping noise when marking off a task, and display customization.

## Diagrams

### Architecture

```mermaid
flowchart LR
    subgraph Phone["User's phone"]
        Web["Web app<br/>React + Vite"]
        NFC["NFC tag + iOS Shortcut"]
        NtfyApp["ntfy app"]
    end

    subgraph AWS["AWS (us-west-2)"]
        CFApp["CloudFront<br/>taskfocuser.chloesneddon.com"]
        S3["S3 bucket (private)<br/>built web app"]
        CFApi["CloudFront<br/>api.taskfocuser.chloesneddon.com"]
        Api["API Lambda<br/>Node 22 + Express"]
        Sched["EventBridge Scheduler<br/>rate(1 minute)"]
        Rem["Reminders Lambda"]
    end

    subgraph Supabase
        Auth["Supabase Auth"]
        DB[("PostgreSQL")]
    end

    Ntfy["ntfy.sh"]

    subgraph CICD["CI/CD"]
        Repo["GitHub repo<br/>push to main"]
        GHA["GitHub Actions<br/>infra/deploy.sh"]
    end

    Web -->|load app| CFApp --> S3
    Web -->|sign in, get JWT| Auth
    Web -->|API calls + JWT| CFApi
    NFC -->|POST /scan + scan key| CFApi
    CFApi -->|Function URL| Api
    Api -->|verify JWT, keys cached| Auth
    Api -->|read / write| DB
    Sched -->|every minute| Rem
    Rem -->|due tasks + completions| DB
    Rem -->|notify only if not done| Ntfy
    Ntfy -->|push notification| NtfyApp
    Repo --> GHA -->|SAM deploy, S3 sync, cache invalidation| AWS
```

### Database (Supabase PostgreSQL)

```mermaid
erDiagram
    AUTH_USERS ||--|| USERS : "has profile"
    USERS ||--o{ TASKS : owns
    TASKS ||--o{ COMPLETION_EVENTS : "completed by"

    AUTH_USERS {
        uuid id PK "managed by Supabase Auth (passwords, sessions)"
    }

    USERS {
        bigint id PK
        uuid auth_id FK,UK "auth.users.id"
        text email
        text first_name
        text last_name
        text username UK
        text ntfy_topic "where phone notifications are sent"
        text timezone "IANA name, default UTC"
        boolean is_admin "can invite people"
        timestamptz created_at
    }

    TASKS {
        bigint id PK
        bigint user_id FK
        text name
        text message "notification body"
        text scan_key_hash UK "SHA-256 of NFC scan key"
        timestamptz scan_key_last_used_at
        timestamptz tag_linked_at "NULL = tag not set up"
        timestamptz next_reminder_at "indexed for the scheduler"
        timestamptz last_reminder_at
        interval reminder_interval "NULL = one-off"
        boolean active
        boolean skip "skip next reminder once"
        timestamptz archived_at "NULL = not archived"
        timestamptz created_at
    }

    COMPLETION_EVENTS {
        bigint id PK
        bigint task_id FK
        timestamptz completed_at
        text source "nfc or manual"
    }
```



## Demo video or GIF


https://github.com/user-attachments/assets/b3334bfc-76b3-4eba-ac0a-61a28086236f


## What I learned (at least 3 key learnings)

## Does your project integrate with AI? If yes, describe.

## How did you use AI to build your project?

## Why this project is interesting to you

## Explanation of failover strategy, scaling, performance, authentication, concurrency (if applicable)
