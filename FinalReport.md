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


## What I learned
This project taught me about many powerful tools. I decided to use Supabase to host my postgres database. While exploring security concerns, I was able to learn about Supabase Auth. I learned that Supabase could handle my user authentications by pointing my login to the Supabase Auth Project instead of my service. Not only did this eliminate the need for me to handle authentication myself, it added an option that I wouldn't have been able to write myself in the time this project was to be completed. Supabase uses rolling tokens and refresh tokens that refresh every hour. This means that my user could stay logged in indefinately -- perfect for a native feeling ios app.

I also learned effective techniques for using AI to help with my projects. One of these techniques was having AI write a list of critiques on my project. I told it to make sure it didn't look too 'AI generic'. The feedback that the bot gave me when I used it not only to write the code itself but to critique it was so helpful. Additionally, I found that when I gave my agent too many tasks at once, the tasks were performed to a lesser degree. When I told the agent to work on only specific task, I found that the outcome of that interaction was much more effective. An example of this is when I gave it a singular task, it found a related bug and fixed that bug while working on the original request. When more than one task was given, it never self-executed tasks like this. I will be using these techniques more frequently on my projects in the future.

Finally, I learned about an open source project called ntfy. I thought that this was a really great resource for my project because I wanted to be able to send notifications effectively to my ios device. Ntfy allowed me to do this by setting up whats called a listening topic. These topics can be public or private, although private topics are a paid tier. You can download the app on your device, and select a topic you would like to listen to. Anytime a notification is posted to that topic, that device is notified. Anyone can post to a topic through a POST to https://ntfy.sh/<topic>. The coolest part of this is that you can specifiy headers in this post which redirect you to a url when that notification is selected from the device. In my architecture, I had my notification lambda post to a user's individual topic when a notification needed to be sent. I included the URL to the task item that the notification was for. Users then recieved the notification, clicked on the notification, and the webapp opened on their device to that task if they were logged in. 

## Does your project integrate with AI? If yes, describe.
My project does not integrate with AI.

## How did you use AI to build your project?
I used AI to write 100% of the code that is contained in this project. As I worked with AI to write the code, I focused on making high level decisions about infrastructure and architecture. My priorities were a cost-effective approach, native mobile app feel for ios, and security. Much of my time was spent discussing decision options with Claude, workshopping new solutions, orchestrating the order of tasks, testing and refining the application. I learned a lot about the resources I decided to use as a result.

One of the most effective uses of AI was after most of my code was written. In this session, I asked my AI agent to critique my web app and give me feedback for how to make it less clunky. The information that came from this session leveled up my application significantly. In this session, I learned about PWA Manifest. Making this simple change, made my application feel more natural and work better.

## Why this project is interesting to you
I was first interested in this project because it was something that I wanted to build to fit my own needs. As a person with ADHD, task managing apps have improved my life in so many ways. However, I found that the longer I used an app, the less effective it became because of notification fatigue. I thought of this app to help me stay motivated to remember my tasks by simplifying the process of completing them. 

While working on this project, there were many interesting problems to solve. One of which was deciding rules for when a task was marked as completed, which event it marked off. Since notifications are silenced before they happen with marking a task as complete, I had to decide what would happen if a task was overdue. I decided that an overdue task could be completed only on the day it was due. Working out problems like this kept me interested in this project.

## Explanation of failover strategy, scaling, performance, authentication, concurrency (if applicable)

### Authentication
- Users sign in with Supabase Auth. This uses an access token and refresh token. I decided that accounts are created by invitation only.
- Each API request checks authentication against supabase 
- NFC tags don't use a user's authentication token, instead they are generated a Bearer Token with no expiration which is put into the Auth of the /scan api
- Ntfy topics are randomly generated strings to create more privacy because anyone can technically subscribe to any public topic (I discovered that IOS 16+ allows for push notifications from web apps on the home page. My follow up plan is to switch to this and remove ntfy entirely)

### Scaling
- Since my main goal was to build something that I would be able to maintain and use, I priorized cost effective scaling stategies.
- I utilized 2 lambda functions for my server, one of which is requested every minute to check for notifications. 
- CloudFront serves the web app

### Performance
- Lambda functions work well after being spun up, but can be slow if left inactive. Performance is fast when spun-up and unsurprisingly slow when it has been inactive for a while.
- Created a partial index on next_reminder_at which covers only active tasks. This was to enable the reminder check every minute find due tasks without having to scan the whole table
- Lambda and supabase are both connected in the same region to faciliate faster communication

### Concurrency & Failover
- Some simple database and deployment concurrency locks
- No true failover 




