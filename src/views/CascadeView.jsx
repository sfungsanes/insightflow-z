import React from 'react';
import { Card, CascadeNode } from '../components';

export function CascadeView({ buildTree }) {
  return (
    <Card className="overflow-x-auto overflow-y-auto min-h-[400px] md:min-h-[500px] flex justify-center bg-slate-50 items-start pt-6 md:pt-10 px-2 md:px-6">
      <CascadeNode node={buildTree()} />
    </Card>
  );
}
