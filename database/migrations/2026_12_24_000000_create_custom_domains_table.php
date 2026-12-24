<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('custom_domains', function (Blueprint $table): void {
            $table->increments('id');
            $table->unsignedInteger('server_id');
            $table->unsignedInteger('created_by')->nullable();
            $table->unsignedInteger('allocation_id')->nullable();
            $table->string('domain', 253)->unique();
            // none, letsencrypt, imported
            $table->string('ssl_mode', 20)->default('none');
            // none, pending, active, failed
            $table->string('ssl_status', 20)->default('none');
            // Encrypted by the model; never returned by the API.
            $table->mediumText('certificate')->nullable();
            $table->mediumText('private_key')->nullable();
            $table->string('issuer', 191)->nullable();
            $table->string('subject', 191)->nullable();
            $table->string('fingerprint', 191)->nullable();
            $table->json('domains')->nullable();
            $table->timestamp('certificate_issued_at')->nullable();
            $table->timestamp('certificate_expires_at')->nullable();
            $table->text('last_error')->nullable();
            $table->timestamps();

            $table->foreign('server_id')->references('id')->on('servers')->cascadeOnDelete();
            $table->foreign('created_by')->references('id')->on('users')->nullOnDelete();
            $table->foreign('allocation_id')->references('id')->on('allocations')->nullOnDelete();
            $table->index(['server_id', 'id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('custom_domains');
    }
};
