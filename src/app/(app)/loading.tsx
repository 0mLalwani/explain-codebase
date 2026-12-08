import { VoxelLogoLoader } from "@/components/loading/voxel-logo-loader";

export default function AppLoading() {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <VoxelLogoLoader label="Loading workspace…" compact />
    </div>
  );
}
