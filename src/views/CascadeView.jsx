import React from 'react';
import { Card, CascadeNode } from '../components';

export function CascadeView({ buildTree }) {
  return (
    <Card className="overflow-x-auto min-h-[500px] flex justify-center bg-slate-50 items-start pt-10">
      <CascadeNode node={buildTree()} />
    </Card>
  );
}
