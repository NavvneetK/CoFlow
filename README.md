# CoFlow

[Open CoFlow](https://coflow-editor.vercel.app/) to write together in real time, try an edit on a separate document branch, and review how it would change the shared version before merging.

## Try document branching

1. Sign in, create a document, and write a paragraph on `main`. Existing documents open on `main` automatically.
2. Wait for **Synced**, choose **New branch**, and enter a name such as `draft-1`. Names can contain up to 40 letters, digits, hyphens or underscores and must start with a letter or digit.
3. Edit the draft. Use **Copy link** to send a collaborator to the same branch. Grant access with **Share** first. A link alone does not grant access.
4. Open the branch menu to switch versions or open a second tab. People on the same branch edit together. Edits on separate branches stay separate until a merge.
5. From the draft, select **Compare**, then **Review merge result**. Green lines are additions and red lines are removals. Check overlapping edits carefully. Yjs combines them automatically.
6. Choose **Confirm merge into main**. The source branch remains available. If either version changed since the preview, refresh the comparison before confirming.

Viewers can compare branches. Editors can create and merge them. The preview shows text, while the merge also carries formatting. Comment threads stay in their original rooms. Deleting a document removes all its branches.

---

## 🚀 Features

### Real-Time Collaboration
- **Live Multi-User Editing:** Multiple users can edit the same document simultaneously with changes reflected in real time.
- **Live Cursors & Presence:** See who is online and where they are editing in the document.
- **Comment Threads:** Add, reply to, and resolve comments on any part of the document.
- **Emoji Reactions:** React to comments with emojis for quick feedback.

### Rich Text Editing
- **Powered by Lexical:** Enjoy a fast, extensible, and accessible rich text editor.
- **Formatting Toolbar:** Headings, bold, italic, underline, lists, and more.
- **Floating Toolbar:** Contextual formatting options appear as you select text.

### Document Management
- **Create, Rename, and Delete Documents:** Manage your documents with ease.
- **Share & Collaborate:** Invite others to collaborate with different access levels (editor/viewer).
- **Access Control:** Only invited users can edit or view documents, with permissions managed via Clerk and Liveblocks.

### Authentication & User Management
- **Clerk Integration:** Secure authentication with Clerk, including social logins.
- **User Avatars & Profiles:** See who is collaborating, with avatars and names.
- **Notifications:** Get notified of document changes and access updates.

### Modern UI/UX
- **Responsive Design:** Works beautifully on desktop and mobile.
- **Light and dark modes.** Use the sun or moon beside notifications on the dashboard or beside Share in the editor. Your browser remembers the preference.
- **shadcn/ui & Radix UI:** Accessible, customizable UI components.

### Performance & Reliability
- **Optimistic UI:** Instant feedback for actions like delete, with background processing.
- **Server Actions & API Routes:** Fast, secure server-side logic using Next.js 15+ features.
- **Error Handling:** Friendly error messages and robust error boundaries.

---

## 🛠️ Tech Stack

- **Next.js 15+** (App Router, Server Actions)
- **React 19**
- **Liveblocks** (real-time collaboration, presence, comments)
- **Lexical** (rich text editor)
- **Clerk** (authentication & user management)
- **shadcn/ui** & **Radix UI** (UI components)
- **Tailwind CSS 4+** (utility-first styling)
- **TypeScript** (type safety)
- **Sentry** (error monitoring)
- **NanoID** (unique IDs for documents)

---

## 📦 Getting Started

### 1. Clone the repository

```bash
git clone https://github.com/NavvneetK/CoFlow.git
cd CoFlow
```

### 2. Install dependencies

```bash
npm ci
```

### 3. Set up environment variables

Create a `.env.local` file and add your Clerk and Liveblocks credentials:

```
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=your_clerk_publishable_key
CLERK_SECRET_KEY=your_clerk_secret_key
LIVEBLOCKS_SECRET_KEY=your_liveblocks_secret_key
```

### 4. Run the development server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and sign in.

### Checks and deployment

```bash
node --test tests/branches.cjs tests/collaboration-auth.cjs
npx tsc --noEmit
npm run lint
npm run build
```

The tests use in-memory Yjs documents and simulated authentication requests. For an end-to-end check, open two signed-in browser sessions on the same branch, verify live edits, then move one session to another branch and verify isolation.

Vercel builds previews for Git feature branches and deploys the Git `main` branch to production. Configure the Clerk and Liveblocks variables in Vercel for each environment. Keep secret keys out of Git. Merging a document in the editor does not trigger a site deployment.

---

## 📝 Usage

- **Sign in** with Clerk (Google, GitHub, etc.).
- **Create a new document** from the dashboard.
- **Edit the document** with rich text features.
- **Invite collaborators** by email and assign editor/viewer roles.
- **Comment and react** on document content.
- **Delete or rename documents** as needed.

---

## 📁 Project Structure

- `src/app/` — Next.js app directory (routing, pages, API)
- `src/components/` — UI components (Editor, Comments, Toolbar, etc.)
- `src/lib/` — Utility functions, server actions, and API integrations
- `public/` — Static assets (SVGs, icons)
- `src/styles/` — Editor and workspace themes
- `tests/` — Branch, merge, and authentication checks

---

## 🤝 Contributing

Contributions are welcome! Please open issues and pull requests for new features, bug fixes, or suggestions.

---

## 📜 License

MIT

---

## 🙏 Acknowledgements

- [Next.js](https://nextjs.org/)
- [Liveblocks](https://liveblocks.io/)
- [Lexical](https://lexical.dev/)
- [Clerk](https://clerk.com/)
- [shadcn/ui](https://ui.shadcn.com/)
- [Radix UI](https://www.radix-ui.com/)

---
