<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('github_deployments', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('server_id');
            $table->unsignedInteger('created_by')->nullable();
            $table->string('repository', 191);
            $table->string('branch', 191)->default('main');
            // Empty string deploys to the server root; otherwise a relative folder such as "backend".
            $table->string('target_path', 191)->default('');
            // Encrypted by the model; never returned by the API.
            $table->text('token')->nullable();
            $table->string('webhook_key', 64)->unique();
            // Encrypted by the model; used to verify X-Hub-Signature-256.
            $table->text('webhook_secret');
            $table->unsignedBigInteger('webhook_id')->nullable();
            $table->text('webhook_error')->nullable();
            $table->boolean('auto_deploy')->default(true);
            $table->boolean('auto_restart')->default(true);
            $table->string('last_status', 20)->nullable();
            $table->text('last_error')->nullable();
            $table->string('last_deployed_sha', 64)->nullable();
            $table->timestamp('last_deployed_at')->nullable();
            $table->timestamps();

            $table->foreign('server_id')->references('id')->on('servers')->cascadeOnDelete();
            $table->foreign('created_by')->references('id')->on('users')->nullOnDelete();
            $table->index(['server_id', 'repository']);
        });

        Schema::create('github_deployment_runs', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('deployment_id');
            $table->string('status', 20)->default('pending');
            $table->string('trigger', 20);
            $table->string('commit_sha', 64)->nullable();
            $table->text('commit_message')->nullable();
            $table->string('pusher', 191)->nullable();
            $table->text('error')->nullable();
            $table->text('restart_error')->nullable();
            $table->timestamp('started_at')->nullable();
            $table->timestamp('finished_at')->nullable();
            $table->timestamps();

            $table->foreign('deployment_id')->references('id')->on('github_deployments')->cascadeOnDelete();
            $table->index(['deployment_id', 'id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('github_deployment_runs');
        Schema::dropIfExists('github_deployments');
    }
};
