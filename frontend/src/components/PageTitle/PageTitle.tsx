import type { ReactNode } from 'react';

const PageTitle = ({ children }: { children: ReactNode }) => {
  return <h1>{children}</h1>;
};

export default PageTitle;
