import 'github';

declare module 'github' {
  export interface IRepositoryCommits {
    data: IRepositoryCommit[],
    meta: {}
  }

  export interface IRepositoryCommit {
    sha: string;
    commit: ICommit;
    url: string;
    html_url: string;
    comments_url: string;
    author: IAuthorOrCommitter;
    committer: IAuthorOrCommitter;
    parents?: IParentsEntity[];
  }

  export interface IParentsEntity {
    sha: string;
    url: string;
    html_url: string;
  }

  export interface ICommit {
    author: ILocalGitAuthor;
    committer: ILocalGitAuthor;
    message: string;
    tree: ITree;
    url: string;
    comment_count: number;
    verification: IVerification;
  }

  export interface IAuthorOrCommitter {
    login: string;
    id: number;
    avatar_url: string;
    gravatar_id: string;
    url: string;
    html_url: string;
    followers_url: string;
    following_url: string;
    gists_url: string;
    starred_url: string;
    subscriptions_url: string;
    organizations_url: string;
    repos_url: string;
    events_url: string;
    received_events_url: string;
    type: string;
    site_admin: boolean;
  }

  export interface ILocalGitAuthor {
    name: string;
    email: string;
    date: string;
  }

  export interface ITree {
    sha: string;
    url: string;
  }

  export interface IVerification {
    verified: boolean;
    reason: string;
    signature?: null;
    payload?: null;
  }
}
