<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('eggs', function (Blueprint $table): void {
            $table->string('banner_url', 2048)->nullable()->after('description');
        });

        Schema::table('servers', function (Blueprint $table): void {
            $table->string('banner_url', 2048)->nullable()->after('description');
        });
    }

    public function down(): void
    {
        Schema::table('servers', function (Blueprint $table): void {
            $table->dropColumn('banner_url');
        });

        Schema::table('eggs', function (Blueprint $table): void {
            $table->dropColumn('banner_url');
        });
    }
};
